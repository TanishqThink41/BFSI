import React, { useState, useEffect } from "react";
import { Handle, Position, NodeProps } from "reactflow";
import axios from "axios";
import { Play, FileText, X, Info } from "lucide-react";
import { FileViewer } from "@/components/file-viewer";

const ProcessingNode: React.FC<NodeProps> = ({ id, data }) => {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [csvData, setCsvData] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [showViewer, setShowViewer] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [explanation, setExplanation] = useState<string>(""); // New state for explanation

  useEffect(() => {
    console.log("ProcessingNode data updated:", data);
    if (data.prompt) {
      setPrompt(data.prompt);
    }
    if (data.explanation) {
      setExplanation(data.explanation);
    }
    // Reset error state when data changes
    setHasError(false);
  }, []);

  const handleProcess = async () => {
    if (!data.file) {
      alert("No file connected! Please link a file node.");
      return;
    }

    setLoading(true);
    const formData = new FormData();

    // Determine which file data we have:
    if (data.file instanceof File) {
      formData.append("file", data.file);
    } else if (data.file.filePath) {
      formData.append("filePath", data.file.filePath);
    } else if (data.file.fileName || data.file.filename) {
      formData.append("fileName", data.file.fileName || data.file.filename);
    } else {
      alert("Invalid file format or missing file information.");
      setLoading(false);
      return;
    }

    formData.append("prompt", prompt);

    try {
      // Choose endpoint based on available file data
      const endpoint =
        data.file instanceof File
          ? "/workflow/process-file/"
          : data.file.filePath
          ? "/workflow/process-file-by-path"
          : "/workflow/process-file-by-name";

      const response = await axios.post(endpoint, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      // Destructure explanation along with other response data
      const { generated_code, csv_output, code_consensus, explanation } = response.data;
      
      // Store the explanation
      setExplanation(explanation || "No explanation available");

      // Process the CSV output if available
      if (csv_output) {
        const rows = csv_output.split("\n").map((row) => row.split(","));
        if (rows.length > 0) {
          const cols = rows[0]; // First row contains headers
          const processedData = rows
            .slice(1)
            .filter((row) => row.length === cols.length)
            .map((row) =>
              Object.fromEntries(row.map((cell, i) => [cols[i], cell]))
            );

          setColumns(cols);
          setCsvData(processedData);
          setShowViewer(true);

          // Save processed data and consensus metrics to the node's data for persistence
          if (data.updateNodeData) {
            data.updateNodeData(id, {
              ...data,
              file: data.file,
              processedData: processedData,
              columns: cols,
              totalRows: data.file.data
                ? data.file.data.length
                : processedData.length,
              generatedCode: generated_code,
              rawCsvOutput: csv_output,
              prompt: prompt,
              consensusMetrics: code_consensus,
              explanation: explanation, // Store explanation in node data
            });
          }
        }
      }

      alert("Processing completed! View CSV output.");
      setHasError(false);
    } catch (error) {
      console.error("Error processing file:", error);
      let errorMessage = "Failed to process file. Check logs.";
      if (error.response && error.response.data) {
        errorMessage =
          error.response.data.detail || error.response.data.error || errorMessage;
      }
      alert(errorMessage);
      setHasError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleViewCSV = () => {
    if (csvData.length > 0 && columns.length > 0) {
      setShowViewer(true);
    } else if (data.processedData && data.columns) {
      setCsvData(data.processedData);
      setColumns(data.columns);
      // Also load explanation from node data if available
      if (data.explanation) {
        setExplanation(data.explanation);
      }
      setShowViewer(true);
    } else {
      alert("No processed data available. Process a file first.");
    }
  };

  // Toggle the info popup on click
  const toggleInfo = () => {
    setShowInfo((prev) => !prev);
  };

  return (
    <div
      className={`p-4 bg-white border-l-4 rounded-lg shadow-md w-[270px] ${
        hasError ? "border-red-500" : "border-green-500"
      } relative`}
    >
      {/* Delete Node Button */}
      <button
        onClick={() => data.deleteNode(id)}
        className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full text-white hover:bg-red-600 transition-colors z-50"
      >
        <X className="h-4 w-4" />
      </button>

      {/* React Flow Handles */}
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />

      {/* Prompt Input */}
      <div className="flex mb-2 relative group">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Enter processing instruction..."
          className="border p-2 w-full rounded text-sm truncate"
        />
        {prompt && (
          <div
            className="absolute bottom-[150%] translate-[-50%] left-0 right-0 mx-auto w-[400px] bg-gradient-to-r from-blue-600 to-blue-400 text-white p-2 rounded-md text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-[40] shadow-lg border border-blue-200 h-max"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="whitespace-pre-wrap break-words">{prompt}</div>
          </div>
        )}
      </div>

      {/* Buttons: Process & View CSV */}
      <div className="flex justify-between items-center mt-2">
        <button
          onClick={handleProcess}
          disabled={loading}
          className="p-1 bg-green-500 text-white rounded shadow-md hover:bg-green-600 flex items-center"
        >
          <Play size={16} className="mr-1" />
          <span>{loading ? "Processing..." : "Process"}</span>
        </button>

        <button
          onClick={handleViewCSV}
          disabled={!csvData.length && !data.processedData}
          className="p-1 bg-blue-500 text-white rounded shadow-md hover:bg-blue-600 flex items-center"
        >
          <FileText size={16} className="mr-1" />
          <span>View CSV</span>
        </button>
      </div>

      {/* Processed Rows Info */}
      {(data.processedData || csvData.length > 0) && (
        <div className="mt-2 text-xs text-green-600">
          ✓ Data processed (
          {data.processedData ? data.processedData.length : csvData.length} rows)
        </div>
      )}

      {/* CSV Viewer Modal */}
      {showViewer && (
        console.log("Rendering FileViewer with data:", csvData, columns),
        <FileViewer
          open={showViewer}
          onClose={() => setShowViewer(false)}
          fileName="Processed CSV"
          data={csvData.length > 0 ? csvData : data.processedData || []}
          columns={columns.length > 0 ? columns : data.columns || []}
          explanation={explanation || data.explanation || ""} // Pass explanation to FileViewer
        />
      )}

      {/* Info Icon for Code Consensus */}
      {data.consensusMetrics && (
        <div className="absolute bottom-2 right-2">
          <button
            onClick={toggleInfo}
            className="p-1 bg-white rounded-full shadow text-blue-600 transition-colors"
            title="View Code Consensus"
          >
            <Info className="h-4 w-4" />
          </button>
          {showInfo && (
            <div className="mt-1 bg-white text-blue-600 p-2 rounded shadow text-xs w-max z-50 absolute right-0">
              Confidence score:{" "}
              {parseFloat(data.consensusMetrics.consensus_rate).toFixed(2)}% out
              of {data.consensusMetrics.total_snippets} snippets, with{" "}
              {data.consensusMetrics.most_common_count} being the same.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ProcessingNode;