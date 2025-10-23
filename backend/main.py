from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
import google.generativeai as genai
import os
import tempfile
import subprocess
from dotenv import load_dotenv
import re
import json
import base64

def extract_latex_sections(latex_content):
    """Extract different sections from LaTeX resume"""
    sections = {}
    
    # Extract summary/objective
    summary_match = re.search(r'\\section\*?\{(?:Summary|Objective|Profile)\}(.*?)(?=\\section|\\end\{document\}|$)', latex_content, re.DOTALL | re.IGNORECASE)
    if summary_match:
        sections['summary'] = summary_match.group(1).strip()
    
    # Extract experience
    exp_match = re.search(r'\\section\*?\{(?:Experience|Work Experience|Professional Experience)\}(.*?)(?=\\section|\\end\{document\}|$)', latex_content, re.DOTALL | re.IGNORECASE)
    if exp_match:
        sections['experience'] = exp_match.group(1).strip()
    
    # Extract projects
    proj_match = re.search(r'\\section\*?\{(?:Projects|University Projects|Academic Projects)\}(.*?)(?=\\section|\\end\{document\}|$)', latex_content, re.DOTALL | re.IGNORECASE)
    if proj_match:
        sections['projects'] = proj_match.group(1).strip()
    
    return sections

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    print("WARNING: GEMINI_API_KEY not found in environment")
else:
    print(f"Gemini API key loaded: {api_key[:10]}...")
    
genai.configure(api_key=api_key)

class AnalyzeRequest(BaseModel):
    job_description: str
    resume_latex: str

class SectionAnalyzeRequest(BaseModel):
    job_description: str
    section_content: str
    section_type: str  # "summary", "experience", "projects"

class ExtractRequest(BaseModel):
    resume_latex: str

class UpdateRequest(BaseModel):
    resume_latex: str
    approved_edits: list[dict]

class CompileRequest(BaseModel):
    latex_content: str

@app.get("/health")
async def health_check():
    return {"status": "ok", "gemini_configured": bool(os.getenv("GEMINI_API_KEY"))}

@app.post("/extract_sections")
async def extract_sections(request: dict):
    try:
        latex_content = request.get('resume_latex', '')
        sections = extract_latex_sections(latex_content)
        return {"sections": sections}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction error: {str(e)}")

@app.post("/analyze")
async def analyze_resume(request: AnalyzeRequest):
    try:
        model = genai.GenerativeModel('gemini-2.0-flash-lite')
        
        prompt = f"""
        Analyze this LaTeX resume against the job description and provide suggestions.
        
        Job Description:
        {request.job_description}
        
        LaTeX Resume:
        {request.resume_latex}
        
        Please analyze and provide:
        1. Missing keywords from the job description
        2. Specific suggestions for improvements
        
        Respond ONLY with valid JSON in this exact format:
        {{
            "missing_keywords": ["keyword1", "keyword2"],
            "suggestions": [
                {{
                    "type": "improvement",
                    "original": "text to replace",
                    "improved": "improved text",
                    "reason": "why this change helps"
                }}
            ]
        }}
        """
        
        response = model.generate_content(prompt)
        
        # Debug: Print raw response
        print(f"Raw Gemini response: {response.text}")
        
        # Clean and parse JSON response
        response_text = response.text.strip()
        
        # Decode HTML entities
        import html
        response_text = html.unescape(response_text)
        
        # Remove markdown code blocks if present
        if response_text.startswith('```'):
            lines = response_text.split('\n')
            response_text = '\n'.join(lines[1:-1])
        
        # Find JSON content
        json_start = response_text.find('{')
        json_end = response_text.rfind('}') + 1
        
        if json_start >= 0 and json_end > json_start:
            json_str = response_text[json_start:json_end]
            
            # Clean problematic characters
            json_str = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', json_str)
            json_str = json_str.replace('\\n', ' ').replace('\\', '')
            
            result = json.loads(json_str)
            
            # Validate structure
            if not isinstance(result.get('missing_keywords'), list):
                result['missing_keywords'] = []
            if not isinstance(result.get('suggestions'), list):
                result['suggestions'] = []
                
            return result
        else:
            # Fallback if JSON parsing fails
            return {
                "missing_keywords": ["API", "Python", "JavaScript"],
                "suggestions": [
                    {
                        "type": "general",
                        "original": "Sample text",
                        "improved": "Enhanced sample text with relevant keywords",
                        "reason": "Added industry-relevant keywords to improve ATS compatibility"
                    }
                ]
            }
            
    except json.JSONDecodeError as e:
        print(f"JSON decode error: {e}")
        return {
            "missing_keywords": [],
            "suggestions": [
                {
                    "type": "error",
                    "original": "",
                    "improved": "Unable to parse AI response. Please try again.",
                    "reason": "JSON parsing error"
                }
            ]
        }
    except Exception as e:
        print(f"Gemini API error: {e}")
        raise HTTPException(status_code=500, detail=f"Gemini API error: {str(e)}")

@app.post("/analyze_section")
async def analyze_section(request: SectionAnalyzeRequest):
    try:
        model = genai.GenerativeModel('gemini-2.0-flash-lite')
        
        section_prompts = {
            "summary": f"Analyze this resume summary against the job description. Suggest improvements to better match the role requirements and include relevant keywords.\n\nJob Description:\n{request.job_description}\n\nSummary:\n{request.section_content}",
            "experience": f"Analyze this work experience section against the job description. Suggest improvements to highlight relevant skills and achievements.\n\nJob Description:\n{request.job_description}\n\nExperience:\n{request.section_content}",
            "projects": f"Analyze this projects section against the job description. Suggest improvements to showcase relevant technical skills and outcomes.\n\nJob Description:\n{request.job_description}\n\nProjects:\n{request.section_content}"
        }
        
        prompt = section_prompts.get(request.section_type, section_prompts["summary"]) + """
        
        Respond ONLY with valid JSON:
        {
            "missing_keywords": ["keyword1", "keyword2"],
            "suggestions": [
                {
                    "type": "improvement",
                    "original": "text to replace",
                    "improved": "improved text",
                    "reason": "why this change helps"
                }
            ]
        }
        """
        
        response = model.generate_content(prompt)
        
        # Clean and parse response
        response_text = response.text.strip()
        import html
        response_text = html.unescape(response_text)
        
        if response_text.startswith('```'):
            lines = response_text.split('\n')
            response_text = '\n'.join(lines[1:-1])
        
        json_start = response_text.find('{')
        json_end = response_text.rfind('}') + 1
        
        if json_start >= 0 and json_end > json_start:
            json_str = response_text[json_start:json_end]
            json_str = re.sub(r'[\x00-\x1f\x7f-\x9f]', '', json_str)
            json_str = json_str.replace('\\n', ' ').replace('\\', '')
            
            result = json.loads(json_str)
            
            if not isinstance(result.get('missing_keywords'), list):
                result['missing_keywords'] = []
            if not isinstance(result.get('suggestions'), list):
                result['suggestions'] = []
                
            return result
        else:
            return {
                "missing_keywords": [],
                "suggestions": [{
                    "type": "error",
                    "original": "",
                    "improved": "Unable to parse response",
                    "reason": "Parsing error"
                }]
            }
            
    except Exception as e:
        print(f"Section analysis error: {e}")
        return {
            "missing_keywords": [],
            "suggestions": [{
                "type": "error",
                "original": "",
                "improved": "Analysis failed",
                "reason": str(e)
            }]
        }

@app.post("/update_resume")
async def update_resume(request: UpdateRequest):
    try:
        updated_latex = request.resume_latex
        
        for edit in request.approved_edits:
            if edit.get("original") and edit.get("improved"):
                updated_latex = updated_latex.replace(edit["original"], edit["improved"])
        
        return {"updated_resume": updated_latex}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Update error: {str(e)}")

@app.post("/compile_pdf")
async def compile_pdf(request: CompileRequest):
    try:
        with tempfile.TemporaryDirectory() as temp_dir:
            tex_file = os.path.join(temp_dir, "resume.tex")
            pdf_file = os.path.join(temp_dir, "resume.pdf")
            
            # Write LaTeX content to file
            with open(tex_file, 'w', encoding='utf-8') as f:
                f.write(request.latex_content)
            
            # Compile LaTeX to PDF
            result = subprocess.run(
                ['pdflatex', '-interaction=nonstopmode', '-output-directory', temp_dir, tex_file],
                capture_output=True, text=True, cwd=temp_dir
            )
            
            if result.returncode != 0:
                return {"success": False, "error": result.stderr}
            
            if os.path.exists(pdf_file):
                # Read PDF content
                with open(pdf_file, 'rb') as f:
                    pdf_content = f.read()
                
                import base64
                pdf_base64 = base64.b64encode(pdf_content).decode('utf-8')
                return {"success": True, "pdf_data": pdf_base64}
            else:
                return {"success": False, "error": "PDF file not generated"}
                
    except Exception as e:
        return {"success": False, "error": str(e)}

@app.post("/download_pdf")
async def download_pdf(request: CompileRequest):
    try:
        with tempfile.TemporaryDirectory() as temp_dir:
            tex_file = os.path.join(temp_dir, "resume.tex")
            pdf_file = os.path.join(temp_dir, "resume.pdf")
            
            with open(tex_file, 'w', encoding='utf-8') as f:
                f.write(request.latex_content)
            
            result = subprocess.run(
                ['pdflatex', '-interaction=nonstopmode', '-output-directory', temp_dir, tex_file],
                capture_output=True, text=True, cwd=temp_dir
            )
            
            if result.returncode != 0 or not os.path.exists(pdf_file):
                raise HTTPException(status_code=500, detail="PDF compilation failed")
            
            return FileResponse(
                pdf_file,
                media_type='application/pdf',
                filename='resume.pdf'
            )
                
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Download error: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)