import { useState, useEffect, useCallback } from 'react';
import Editor from '@monaco-editor/react';
import './App.css';

interface Suggestion {
  type: string;
  original: string;
  improved: string;
  reason: string;
  approved?: boolean;
}

interface AnalysisResult {
  missing_keywords: string[];
  suggestions: Suggestion[];
}

interface Sections {
  summary?: string;
  experience?: string;
  projects?: string;
}

function App() {
  const [jobDescription, setJobDescription] = useState('');
  const [resumeLatex, setResumeLatex] = useState('');
  const [sections, setSections] = useState<Sections>({});
  const [results, setResults] = useState<{[key: string]: AnalysisResult}>({});
  const [loading, setLoading] = useState(false);
  const [pdfData, setPdfData] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [showSidePreview, setShowSidePreview] = useState(false);

  const extractSections = async () => {
    if (!resumeLatex) return;

    try {
      const response = await fetch('http://localhost:8000/extract_sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_latex: resumeLatex }),
      });
      const data = await response.json();
      setSections(data.sections);
    } catch (error) {
      console.error('Error extracting sections:', error);
    }
  };

  const analyzeSection = async (sectionType: string) => {
    if (!jobDescription || !sections[sectionType as keyof Sections]) return;

    setLoading(true);
    try {
      const response = await fetch('http://localhost:8000/analyze_section', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_description: jobDescription,
          section_content: sections[sectionType as keyof Sections],
          section_type: sectionType,
        }),
      });

      const data = await response.json();
      setResults(prev => ({
        ...prev,
        [sectionType]: {
          ...data,
          suggestions: data.suggestions.map((s: Suggestion) => ({ ...s, approved: false }))
        }
      }));
    } catch (error) {
      console.error(`Error analyzing ${sectionType}:`, error);
    } finally {
      setLoading(false);
    }
  };

  const toggleApproval = (sectionType: string, index: number) => {
    setResults(prev => {
      const updated = { ...prev };
      if (updated[sectionType]) {
        updated[sectionType].suggestions[index].approved = !updated[sectionType].suggestions[index].approved;
      }
      return updated;
    });
  };

  const applyChanges = async () => {
    const allApprovedEdits: any[] = [];
    Object.values(results).forEach(result => {
      allApprovedEdits.push(...result.suggestions.filter(s => s.approved));
    });

    try {
      const response = await fetch('http://localhost:8000/update_resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resume_latex: resumeLatex,
          approved_edits: allApprovedEdits,
        }),
      });

      const data = await response.json();
      setResumeLatex(data.updated_resume);
    } catch (error) {
      console.error('Error applying changes:', error);
    }
  };

  const previewPDF = async () => {
    if (!resumeLatex) return;

    setCompiling(true);
    try {
      const response = await fetch('http://localhost:8000/compile_pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latex_content: resumeLatex }),
      });

      const data = await response.json();
      if (data.success) {
        setPdfData(data.pdf_data);
      } else {
        alert('PDF compilation failed: ' + data.error);
      }
    } catch (error) {
      console.error('Error compiling PDF:', error);
      alert('Error compiling PDF');
    } finally {
      setCompiling(false);
    }
  };

  const downloadPDF = async () => {
    if (!resumeLatex) return;

    try {
      const response = await fetch('http://localhost:8000/download_pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latex_content: resumeLatex }),
      });

      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'resume.pdf';
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        alert('PDF download failed');
      }
    } catch (error) {
      console.error('Error downloading PDF:', error);
      alert('Error downloading PDF');
    }
  };

  const compilePDFSilent = useCallback(async () => {
    if (!resumeLatex) return;

    try {
      const response = await fetch('http://localhost:8000/compile_pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latex_content: resumeLatex }),
      });

      const data = await response.json();
      if (data.success) {
        setPdfData(data.pdf_data);
        setShowSidePreview(true);
      }
    } catch (error) {
      console.error('Error compiling PDF:', error);
    }
  }, [resumeLatex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        compilePDFSilent();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [compilePDFSilent]);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Resume Finetuner AI</h1>
          <p className="text-lg text-gray-600">Section-wise LaTeX resume optimization</p>
        </header>

        <div className={`grid gap-6 mb-6 ${showSidePreview ? 'grid-cols-3' : 'lg:grid-cols-2'}`}>
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4">Job Description</h2>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description here..."
              rows={12}
              className="w-full p-3 border border-gray-300 rounded resize-none"
            />
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4">LaTeX Resume</h2>
            <div className="border border-gray-300 rounded mb-4">
              <Editor
                height="300px"
                defaultLanguage="latex"
                value={resumeLatex}
                onChange={(value) => setResumeLatex(value || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  wordWrap: 'on'
                }}
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={extractSections}
                disabled={!resumeLatex}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white px-4 py-2 rounded"
              >
                Extract Sections
              </button>
              <button
                onClick={previewPDF}
                disabled={!resumeLatex || compiling}
                className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white px-4 py-2 rounded"
              >
                {compiling ? 'Compiling...' : 'Preview PDF'}
              </button>
              <button
                onClick={() => setShowSidePreview(!showSidePreview)}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded"
              >
                {showSidePreview ? 'Hide' : 'Show'} Side Preview
              </button>
              <button
                onClick={downloadPDF}
                disabled={!resumeLatex}
                className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-4 py-2 rounded"
              >
                Download PDF
              </button>
            </div>
          </div>

          {showSidePreview && (
            <div className="bg-white p-6 rounded-lg shadow">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold">Live Preview (Ctrl+S)</h2>
                <button
                  onClick={() => setShowSidePreview(false)}
                  className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded text-sm"
                >
                  ×
                </button>
              </div>
              <div className="border border-gray-300 rounded">
                {pdfData ? (
                  <iframe
                    src={`data:application/pdf;base64,${pdfData}`}
                    width="100%"
                    height="400px"
                    title="Live Preview"
                  />
                ) : (
                  <div className="h-96 flex items-center justify-center text-gray-500">
                    Press Ctrl+S to compile and preview
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {Object.keys(sections).length > 0 && (
          <div className="bg-white p-6 rounded-lg shadow mb-6">
            <h2 className="text-xl font-semibold mb-4">Analyze Sections</h2>
            <div className="flex gap-4">
              {Object.keys(sections).map(sectionType => (
                <button
                  key={sectionType}
                  onClick={() => analyzeSection(sectionType)}
                  disabled={!jobDescription || loading}
                  className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-4 py-2 rounded capitalize"
                >
                  Analyze {sectionType}
                </button>
              ))}
            </div>
          </div>
        )}

        {Object.keys(results).length > 0 && (
          <div className="space-y-6">
            {Object.entries(results).map(([sectionType, result]) => (
              <div key={sectionType} className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-xl font-semibold mb-4 capitalize">{sectionType} Analysis</h2>
                
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="font-semibold mb-2">Missing Keywords</h3>
                    <div className="flex flex-wrap gap-2">
                      {result.missing_keywords.map((keyword, index) => (
                        <span key={index} className="bg-red-100 text-red-800 px-3 py-1 rounded-full text-sm">
                          {keyword}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">Suggestions</h3>
                    <div className="space-y-3 max-h-64 overflow-y-auto">
                      {result.suggestions.map((suggestion, index) => (
                        <div key={index} className="border border-gray-200 rounded p-3">
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-xs font-medium text-gray-600">{suggestion.type}</span>
                            <button
                              onClick={() => toggleApproval(sectionType, index)}
                              className={`px-2 py-1 rounded text-xs ${
                                suggestion.approved 
                                  ? 'bg-green-100 text-green-800' 
                                  : 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              {suggestion.approved ? 'Approved' : 'Approve'}
                            </button>
                          </div>
                          
                          {suggestion.original && (
                            <div className="mb-2">
                              <p className="text-xs font-medium text-red-600">Original:</p>
                              <p className="text-xs bg-red-50 p-2 rounded">{suggestion.original}</p>
                            </div>
                          )}
                          
                          <div className="mb-2">
                            <p className="text-xs font-medium text-green-600">Improved:</p>
                            <p className="text-xs bg-green-50 p-2 rounded">{suggestion.improved}</p>
                          </div>
                          
                          <p className="text-xs text-gray-500">{suggestion.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="text-center">
              <div className="flex justify-center gap-4">
                <button
                  onClick={applyChanges}
                  disabled={!Object.values(results).some(r => r.suggestions.some(s => s.approved))}
                  className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-6 py-3 rounded-lg"
                >
                  Apply All Approved Changes
                </button>
                <button
                  onClick={() => setResults({})}
                  className="bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-lg"
                >
                  Clear All Results
                </button>
              </div>
            </div>
          </div>
        )}

        {pdfData && (
          <div className="bg-white p-6 rounded-lg shadow mt-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold">PDF Preview</h2>
              <button
                onClick={() => setPdfData(null)}
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded"
              >
                Close Preview
              </button>
            </div>
            <div className="border border-gray-300 rounded">
              <iframe
                src={`data:application/pdf;base64,${pdfData}`}
                width="100%"
                height="600px"
                title="Resume Preview"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;