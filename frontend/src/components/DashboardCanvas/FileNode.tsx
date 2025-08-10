import React, { useState, useEffect } from "react";
import { Handle, Position, NodeProps } from "reactflow";

interface ProcessedFile {
  fileName: string;
  filePath: string;
  data: any[];
  columns: string[];
}

const FileNode: React.FC<NodeProps> = ({ id, data }) => {
  // file can be either a browser File (from user upload) or a processed file object
  const [file, setFile] = useState<ProcessedFile | File | null>(data.file || null);
  const [downloadUrl, setDownloadUrl] = useState<string>("");

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      const uploadedFile = event.target.files[0];
      setFile(uploadedFile);
      data.updateNodeData(id, { file: uploadedFile });
      console.log("File uploaded:", uploadedFile.name);
    }
  };

  // Type guard to check if the file is a ProcessedFile
  const isProcessedFile = (file: any): file is ProcessedFile => {
    return file && "fileName" in file && "filePath" in file && "data" in file && "columns" in file;
  };

  // When a processed file is available, set the download URL from its filePath.
  useEffect(() => {
    if (file && isProcessedFile(file)) {
      setDownloadUrl(file.filePath);
      console.log("Processed file detected:", file.fileName, file.filePath);
    }
  }, [file]);

  return (
    <div className="p-4 bg-white border-l-4 rounded-lg shadow-md w-64 border-blue-500">
      <div className="font-medium text-gray-700 mb-2">File Source</div>
      {file ? (
        <div className="mb-3">
          <div className="flex items-center bg-blue-50 p-2 rounded-md">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5 text-blue-500 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <span className="text-sm text-blue-700 truncate">
              {isProcessedFile(file) ? file.fileName : file.name}
            </span>
          </div>
        </div>
      ) : (
        <div className="mb-3">
          <input
            type="file"
            onChange={handleFileUpload}
            className="block w-full text-sm text-gray-500
              file:mr-4 file:py-2 file:px-4
              file:rounded-full file:border-0
              file:text-sm file:font-semibold
              file:bg-blue-50 file:text-blue-700
              hover:file:bg-blue-100"
          />
        </div>
      )}
      <Handle type="source" position={Position.Right} style={{ background: "#4F46E5" }} />
    </div>
  );
};

export default FileNode;
