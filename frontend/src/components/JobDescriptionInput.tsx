import React from 'react';
import { useStore } from '../store/useStore';

export const JobDescriptionInput: React.FC = () => {
  const { jobDescription, setJobDescription } = useStore();

  return (
    <div className="flex flex-col h-full">
      <h2 className="text-lg font-semibold mb-3 text-gray-800">Job Description</h2>
      <textarea
        value={jobDescription}
        onChange={(e) => setJobDescription(e.target.value)}
        placeholder="Paste the job description here..."
        className="flex-1 p-3 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
    </div>
  );
};