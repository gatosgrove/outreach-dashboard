'use client';

import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';

interface ImportCSVProps {
  onSuccess?: () => void;
}

export default function ImportCSV({ onSuccess }: ImportCSVProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.name.toLowerCase().endsWith('.csv')) {
      alert('Please select a CSV file');
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/import', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (response.ok && data.success) {
        alert(
          `✅ Import Complete!\n\n` +
          `Total rows: ${data.total || 0}\n` +
          `Imported: ${data.imported || 0}\n` +
          `Skipped: ${data.skipped || 0}\n` +
          `  - Duplicates: ${data.duplicates || 0}\n` +
          `  - Invalid emails: ${data.invalidEmails || 0}`
        );
        
        // Call success callback to refresh data
        if (onSuccess) {
          onSuccess();
        }
      } else {
        alert(`❌ Import Failed\n\n${data.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Import error:', error);
      alert(`❌ Import Failed\n\nNetwork error or server unavailable`);
    } finally {
      setUploading(false);
      // Reset the file input so the same file can be selected again
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <>
      <button
        onClick={handleClick}
        disabled={uploading}
        className={`
          inline-flex items-center justify-center font-medium rounded-lg 
          transition-colors duration-150 focus:outline-none focus:ring-2 
          focus:ring-offset-2 px-4 py-2 text-sm
          bg-brand-600 text-white hover:bg-brand-700 focus:ring-brand-500
          ${uploading ? 'opacity-50 cursor-not-allowed' : ''}
        `}
      >
        {uploading ? (
          <>
            <svg 
              className="animate-spin -ml-1 mr-2 h-4 w-4" 
              fill="none" 
              viewBox="0 0 24 24"
            >
              <circle 
                className="opacity-25" 
                cx="12" 
                cy="12" 
                r="10" 
                stroke="currentColor" 
                strokeWidth="4" 
              />
              <path 
                className="opacity-75" 
                fill="currentColor" 
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" 
              />
            </svg>
            Importing...
          </>
        ) : (
          <>
            <Upload className="w-4 h-4 mr-2" />
            Import CSV
          </>
        )}
      </button>
      
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleFileChange}
        className="hidden"
      />
    </>
  );
}


