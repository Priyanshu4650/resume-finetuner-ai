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
    <div className="min-h-screen p-4 md:p-8 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400/20 rounded-full blur-3xl animate-float"></div>
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-purple-400/20 rounded-full blur-3xl animate-float" style={{ animationDelay: '2s' }}></div>
        <div className="absolute top-1/2 left-1/2 w-80 h-80 bg-indigo-400/20 rounded-full blur-3xl animate-float" style={{ animationDelay: '4s' }}></div>
      </div>

      <div className="max-w-7xl mx-auto relative">
        <header className="text-center mb-12 animate-slide-up">
          <div className="inline-block mb-4">
            <div className="relative">
              <h1 className="text-5xl md:text-6xl font-bold gradient-text mb-3 tracking-tight">
                Resume Finetuner AI
              </h1>
              <div className="absolute -bottom-2 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-full"></div>
            </div>
          </div>
          <p className="text-lg md:text-xl text-slate-600 font-medium">
            AI-Powered LaTeX Resume Optimization
          </p>
          <p className="text-sm text-slate-500 mt-2">
            Analyze, optimize, and perfect your resume with intelligent suggestions
          </p>
        </header>

        <div className={`grid gap-6 mb-8 transition-all duration-500 ${showSidePreview ? 'grid-cols-1 lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
          <div className="glass-card p-6 md:p-8 rounded-2xl animate-scale-in hover:shadow-2xl transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-slate-800">Job Description</h2>
            </div>
            <textarea
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description here..."
              rows={12}
              className="w-full p-4 border-2 border-slate-200 rounded-xl resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-300 bg-white/50 backdrop-blur-sm hover:bg-white/80 font-mono text-sm"
            />
          </div>

          <div className="glass-card p-6 md:p-8 rounded-2xl animate-scale-in hover:shadow-2xl transition-all duration-300 group" style={{ animationDelay: '0.1s' }}>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-slate-800">LaTeX Resume</h2>
            </div>
            <div className="border-2 border-slate-200 rounded-xl mb-4 overflow-hidden shadow-inner hover:border-purple-300 transition-colors duration-300">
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
            <div className="flex flex-wrap gap-2">
              <button
                onClick={extractSections}
                disabled={!resumeLatex}
                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-gray-400 disabled:to-gray-500 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 disabled:transform-none disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                Extract Sections
              </button>
              <button
                onClick={previewPDF}
                disabled={!resumeLatex || compiling}
                className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:from-gray-400 disabled:to-gray-500 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 disabled:transform-none disabled:cursor-not-allowed flex items-center gap-2"
              >
                {compiling ? (
                  <>
                    <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Compiling...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                    Preview PDF
                  </>
                )}
              </button>
              <button
                onClick={() => setShowSidePreview(!showSidePreview)}
                className="bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
                {showSidePreview ? 'Hide' : 'Show'} Side Preview
              </button>
              <button
                onClick={downloadPDF}
                disabled={!resumeLatex}
                className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 disabled:from-gray-400 disabled:to-gray-500 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 disabled:transform-none disabled:cursor-not-allowed flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download PDF
              </button>
            </div>
          </div>

          {showSidePreview && (
            <div className="glass-card p-6 md:p-8 rounded-2xl animate-scale-in hover:shadow-2xl transition-all duration-300 group" style={{ animationDelay: '0.2s' }}>
              <div className="flex justify-between items-center mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-slate-800">Live Preview</h2>
                    <p className="text-xs text-slate-500">Press Ctrl+S to compile</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSidePreview(false)}
                  className="bg-red-500 hover:bg-red-600 text-white w-8 h-8 rounded-lg text-lg font-bold shadow-lg hover:shadow-xl transform hover:scale-110 transition-all duration-300 flex items-center justify-center"
                >
                  ×
                </button>
              </div>
              <div className="border-2 border-slate-200 rounded-xl overflow-hidden shadow-inner">
                {pdfData ? (
                  <iframe
                    src={`data:application/pdf;base64,${pdfData}`}
                    width="100%"
                    height="400px"
                    title="Live Preview"
                  />
                ) : (
                  <div className="h-96 flex flex-col items-center justify-center text-slate-500 bg-slate-50/50">
                    <svg className="w-16 h-16 mb-4 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <p className="text-lg font-medium">Press Ctrl+S to compile and preview</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {Object.keys(sections).length > 0 && (
          <div className="glass-card p-6 md:p-8 rounded-2xl mb-8 animate-slide-up hover:shadow-2xl transition-all duration-300">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                </svg>
              </div>
              <h2 className="text-2xl font-bold text-slate-800">Analyze Sections</h2>
            </div>
            <div className="flex flex-wrap gap-3">
              {Object.keys(sections).map(sectionType => (
                <button
                  key={sectionType}
                  onClick={() => analyzeSection(sectionType)}
                  disabled={!jobDescription || loading}
                  className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 disabled:from-gray-400 disabled:to-gray-500 text-white px-6 py-3 rounded-xl capitalize font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 disabled:transform-none disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Analyzing...
                    </span>
                  ) : (
                    `Analyze ${sectionType}`
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {Object.keys(results).length > 0 && (
          <div className="space-y-6 animate-fade-in">
            {Object.entries(results).map(([sectionType, result], idx) => (
              <div key={sectionType} className="glass-card p-6 md:p-8 rounded-2xl hover:shadow-2xl transition-all duration-300 animate-slide-up" style={{ animationDelay: `${idx * 0.1}s` }}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-800 capitalize">{sectionType} Analysis</h2>
                </div>
                
                <div className="grid md:grid-cols-2 gap-8">
                  <div>
                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500"></span>
                      Missing Keywords
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {result.missing_keywords.map((keyword, index) => (
                        <span key={index} className="bg-gradient-to-r from-red-100 to-pink-100 text-red-700 px-4 py-2 rounded-full text-sm font-semibold shadow-sm hover:shadow-md transform hover:scale-105 transition-all duration-300 border border-red-200">
                          {keyword}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-green-500"></span>
                      Suggestions
                    </h3>
                    <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                      {result.suggestions.map((suggestion, index) => (
                        <div key={index} className="border-2 border-slate-200 rounded-xl p-4 bg-white/50 backdrop-blur-sm hover:bg-white/80 hover:border-blue-300 transition-all duration-300 hover:shadow-lg">
                          <div className="flex justify-between items-start mb-3">
                            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider bg-slate-100 px-3 py-1 rounded-full">{suggestion.type}</span>
                            <button
                              onClick={() => toggleApproval(sectionType, index)}
                              className={`px-4 py-1.5 rounded-lg text-xs font-semibold shadow-md hover:shadow-lg transform hover:scale-105 transition-all duration-300 ${
                                suggestion.approved 
                                  ? 'bg-gradient-to-r from-green-500 to-emerald-500 text-white' 
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {suggestion.approved ? '✓ Approved' : 'Approve'}
                            </button>
                          </div>
                          
                          {suggestion.original && (
                            <div className="mb-3">
                              <p className="text-xs font-bold text-red-600 mb-1 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                                Original:
                              </p>
                              <p className="text-xs bg-gradient-to-r from-red-50 to-pink-50 p-3 rounded-lg border border-red-100">{suggestion.original}</p>
                            </div>
                          )}
                          
                          <div className="mb-3">
                            <p className="text-xs font-bold text-green-600 mb-1 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                              Improved:
                            </p>
                            <p className="text-xs bg-gradient-to-r from-green-50 to-emerald-50 p-3 rounded-lg border border-green-100">{suggestion.improved}</p>
                          </div>
                          
                          <p className="text-xs text-slate-600 italic bg-slate-50 p-2 rounded-lg">{suggestion.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="text-center animate-slide-up">
              <div className="flex flex-wrap justify-center gap-4">
                <button
                  onClick={applyChanges}
                  disabled={!Object.values(results).some(r => r.suggestions.some(s => s.approved))}
                  className="bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 disabled:from-gray-400 disabled:to-gray-500 text-white px-8 py-4 rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl transform hover:-translate-y-1 transition-all duration-300 disabled:transform-none disabled:cursor-not-allowed flex items-center gap-3"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Apply All Approved Changes
                </button>
                <button
                  onClick={() => setResults({})}
                  className="bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white px-8 py-4 rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl transform hover:-translate-y-1 transition-all duration-300 flex items-center gap-3"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Clear All Results
                </button>
              </div>
            </div>
          </div>
        )}

        {pdfData && !showSidePreview && (
          <div className="glass-card p-6 md:p-8 rounded-2xl mt-8 animate-scale-in hover:shadow-2xl transition-all duration-300">
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-slate-800">PDF Preview</h2>
              </div>
              <button
                onClick={() => setPdfData(null)}
                className="bg-gradient-to-r from-red-600 to-pink-600 hover:from-red-700 hover:to-pink-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                Close Preview
              </button>
            </div>
            <div className="border-2 border-slate-200 rounded-xl overflow-hidden shadow-inner">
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