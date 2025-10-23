import { create } from 'zustand';

export interface SuggestedEdit {
  original: string;
  suggested: string;
  approved?: boolean;
}

interface AppState {
  jobDescription: string;
  resumeCode: string;
  missingKeywords: string[];
  suggestedEdits: SuggestedEdit[];
  isLoading: boolean;
  setJobDescription: (jd: string) => void;
  setResumeCode: (code: string) => void;
  setAnalysisResults: (keywords: string[], edits: SuggestedEdit[]) => void;
  approveSuggestion: (index: number) => void;
  rejectSuggestion: (index: number) => void;
  setLoading: (loading: boolean) => void;
  applyApprovedEdits: () => void;
}

export const useStore = create<AppState>((set, get) => ({
  jobDescription: '',
  resumeCode: '',
  missingKeywords: [],
  suggestedEdits: [],
  isLoading: false,
  
  setJobDescription: (jd) => set({ jobDescription: jd }),
  setResumeCode: (code) => set({ resumeCode: code }),
  
  setAnalysisResults: (keywords, edits) => set({
    missingKeywords: keywords,
    suggestedEdits: edits.map(edit => ({ ...edit, approved: false }))
  }),
  
  approveSuggestion: (index) => set((state) => ({
    suggestedEdits: state.suggestedEdits.map((edit, i) =>
      i === index ? { ...edit, approved: true } : edit
    )
  })),
  
  rejectSuggestion: (index) => set((state) => ({
    suggestedEdits: state.suggestedEdits.map((edit, i) =>
      i === index ? { ...edit, approved: false } : edit
    )
  })),
  
  setLoading: (loading) => set({ isLoading: loading }),
  
  applyApprovedEdits: () => {
    const { resumeCode, suggestedEdits } = get();
    let updatedCode = resumeCode;
    
    suggestedEdits
      .filter(edit => edit.approved)
      .forEach(edit => {
        updatedCode = updatedCode.replace(edit.original, edit.suggested);
      });
    
    set({ resumeCode: updatedCode });
  }
}));