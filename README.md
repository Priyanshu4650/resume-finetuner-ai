# Resume Finetuner AI

AI-powered resume optimizer that analyzes job descriptions and suggests improvements to your LaTeX resume using Google's Gemini Flash API.

## Features

- **LaTeX Resume Editor**: Monaco Editor with syntax highlighting
- **AI Analysis**: Gemini Flash API integration for intelligent suggestions
- **Missing Keywords Detection**: Identifies important keywords from job descriptions
- **Smart Suggestions**: AI-powered bullet point improvements
- **Approve/Reject System**: Review and selectively apply suggestions
- **Real-time Updates**: Automatically updates LaTeX code with approved changes

## Setup

### Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Create `.env` file:
```bash
cp .env.example .env
```

4. Add your Gemini API key to `.env`:
```
GEMINI_API_KEY=your_actual_api_key_here
```

5. Run the server:
```bash
python main.py
```

### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start development server:
```bash
npm run dev
```

## Usage

1. Paste your job description in the left panel
2. Add your LaTeX resume code in the Monaco Editor (right panel)
3. Click "Generate Suggestions" to analyze with AI
4. Review missing keywords and suggested improvements
5. Approve/reject individual suggestions
6. Click "Apply Approved Changes" to update your resume

## API Endpoints

- `POST /analyze` - Analyze resume against job description
- `POST /update_resume` - Apply approved edits to resume

## Tech Stack

- **Frontend**: React + TypeScript + Vite + TailwindCSS + Monaco Editor + Zustand
- **Backend**: FastAPI + Python + Gemini Flash API