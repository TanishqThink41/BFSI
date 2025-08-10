import React, { useState, useEffect, FC, Fragment } from "react";
import { useNavigate } from "react-router-dom";
import axios, { AxiosError } from "axios";
import { Header } from "@/components/layout/header";
import { FileIcon, Trash2, MoreVertical, Eye, Edit, Play, Search } from "lucide-react";

import { UploadIcon } from "@/components/icons/UploadIcon";
import Frame1000004231 from "@/assets/Frame1000004231.jpg";
import { FileUploadDialog } from "@/components/file-upload-dialog";
import { FileViewer } from "@/components/file-viewer";

// API base URL configuration
const API_BASE_URL = "";

//
// INTERFACES
//
interface Prompt {
  id?: number;
  name?: string;
  promptText?: string;
  pandasCode: string;
}

interface Workflow {
  id: number;
  workflow_name: string;
  createdAt?: string;
  prompts?: Prompt[];
}

interface FileHistory {
  id: number | string;
  name: string;
  type: string;
  status: string;
  createdAt: Date;
  userId: number;
}

interface ProcessedFile {
  fileName: string;
  filePath: string;
  data: any;
  columns: any;
  prompts?: Prompt[];
}

interface HeaderDescription {
  original_header: string;
  description: string;
  columns_required: string[];
}

// workflow.prompts
const mockAgents: Prompt[] = [
  {
    id: 1,
    promptText:
      "Identify payroll deductions where the actual total deduction matches the master total despite leave without pay.",
    pandasCode: "Code for agent 1",
  },
  {
    id: 2,
    promptText:
      "Capture past employees who are receiving both actual net pay and retirement benefit pay.",
    pandasCode: "Code for agent 2",
  },
  {
    id: 3,
    promptText:
      "Bi-weekly (semi-monthly) trend comparison of actual net pay by employee.",
    pandasCode: "Code for agent 3",
  },
  {
    id: 4,
    promptText:
      "Isolate payroll payments where the payment date is after the employee departure/termination date.",
    pandasCode: "Code for agent 4",
  },
  {
    id: 5,
    promptText:
      "Capture potential duplicate payroll payments to the same account number in the same payment period.",
    pandasCode: "Code for agent 5",
  },
  {
    id: 6,
    promptText:
      "Capture potential duplicate payroll payments to the same social security number in the same payment period.",
    pandasCode: "Code for agent 6",
  },
  {
    id: 7,
    promptText:
      "Capture potential duplicate payroll payments to different employees having the same date of birth in the same payment period.",
    pandasCode: "Code for agent 7",
  },
];

//
// MODAL COMPONENTS
//

// AgentsApplyModal: Shows agents (prompts) after applying a new file
interface AgentsApplyModalProps {
  open: boolean;
  onClose: () => void;
  agents: Prompt[];
  onViewCsv: (index: number) => void;
}

const AgentsApplyModal: FC<AgentsApplyModalProps> = ({
  open,
  onClose,
  agents,
  onViewCsv,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white w-[500px] max-h-[400px] overflow-y-auto rounded-md p-4 shadow-lg">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-semibold text-lg">Agents</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-black">
            X
          </button>
        </div>

        {/* Agents List */}
        <ul className="space-y-3">
          {agents.map((agent, idx) => (
            <li
              key={agent.id ?? idx}
              className="flex items-center justify-between border-b pb-2"
            >
              <div>
                <p className="font-medium">
                  {idx + 1}. {agent.name || agent.promptText}
                </p>
                <p className="text-xs text-gray-500 mt-1">{agent.pandasCode}</p>
              </div>
              <button
                className="text-gray-700 hover:text-blue-600 flex items-center gap-1"
                onClick={() => onViewCsv(idx)}
              >
                <Eye className="h-4 w-4" />
                <span>View</span>
              </button>
            </li>
          ))}
        </ul>

        {/* Modal Footer */}
        <div className="mt-4 text-right">
          <button
            onClick={onClose}
            className="bg-gray-200 hover:bg-gray-300 px-3 py-1 rounded mr-2"
          >
            Close
          </button>
          {/* Generate PPT button moved here from the ProcessedCsvModal */}
          <button className="bg-blue-600 text-white px-4 py-1 rounded hover:bg-blue-700">
            Generate PPT
          </button>
        </div>
      </div>
    </div>
  );
};

// ProcessedCsvModal: Shows mock processed CSV data with tabs & actions
interface ProcessedCsvModalProps {
  open: boolean;
  onClose: () => void;
  selectedAgent: {
    promptText: string;
    data: string;
    explanation: string;
  } | null;
}

const ProcessedCsvModal: FC<ProcessedCsvModalProps> = ({
  open,
  onClose,
  selectedAgent,
}) => {
  const [activeTab, setActiveTab] = useState<"table" | "explanation">("table");

  if (!open || !selectedAgent) return null;

  // Convert CSV to JSON
  const parseCsvToJson = (csv: string) => {
    const [headerLine, ...rows] = csv.trim().split("\n");
    const headers = headerLine.split(",");
    return rows.map((row) => {
      const values = row.split(",");
      const obj: Record<string, string> = {};
      headers.forEach((header, i) => {
        obj[header.trim()] = values[i]?.trim() ?? "";
      });
      return obj;
    });
  };

  const tableData = parseCsvToJson(selectedAgent.data);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-2">
      <div className="bg-white w-[900px] max-h-[90vh] overflow-y-auto rounded-md p-4 shadow-lg">
        <div className="mb-4 flex justify-between items-center">
          <h2 className="font-semibold text-xl">Processed CSV</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-black">
            X
          </button>
        </div>
        {/* Tab Switcher */}
        <div className="flex mb-4">
          <button
            onClick={() => setActiveTab("table")}
            className={`px-4 py-2 border-b-2 ${activeTab === "table"
                ? "border-blue-500 text-blue-500"
                : "text-gray-600"
              }`}
          >
            Table View
          </button>
          <button
            onClick={() => setActiveTab("explanation")}
            className={`px-4 py-2 border-b-2 ${activeTab === "explanation"
                ? "border-blue-500 text-blue-500"
                : "text-gray-600"
              }`}
          >
            Explanation
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === "table" ? (
          <div className="overflow-x-auto">
            <table className="min-w-full border text-left">
              <thead className="bg-gray-100">
                <tr>
                  {Object.keys(tableData[0] || {}).map((key) => (
                    <th key={key} className="py-2 px-3 border-b">
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tableData.map((row, idx) => (
                  <tr
                    key={idx}
                    className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
                  >
                    {Object.values(row).map((val, i) => (
                      <td key={i} className="py-2 px-3 border-b">
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-auto">
            <div
              className="prose max-w-none"
              dangerouslySetInnerHTML={{
                __html:
                  selectedAgent.explanation ||
                  "<p><em>No explanation available</em></p>",
              }}
            />
          </div>
        )}

        {/* Footer */}
        <div className="mt-4 flex justify-end">
          <button
            onClick={onClose}
            className="bg-gray-200 hover:bg-gray-300 px-4 py-1 rounded"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

//
// MAIN DASHBOARD COMPONENT
//
const Setup: FC = () => {
  // Upload and file management states
  const [uploadDialogOpen, setUploadDialogOpen] = useState<boolean>(false);
  const [fileViewerOpen, setFileViewerOpen] = useState<boolean>(false);
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string>("");
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadStatusMessage, setUploadStatusMessage] = useState<string>("");
  const [mergedData, setMergedData] = useState<any[]>([]);
  const [mergedColumns, setMergedColumns] = useState<any[]>([]);
  const [mergedFilePath, setMergedFilePath] = useState<string>("");
  const [files, setFiles] = useState<FileHistory[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeTab, setActiveTab] = useState<"data" | "workflow">("data");
  const [selectedAgentIndex, setSelectedAgentIndex] = useState<number | null>(
    null
  );
  const [headers, setHeaders] = useState<any[]>([]);
  const [headerDescriptions, setHeaderDescriptions] = useState<HeaderDescription[]>([]);
  const [selectedHeader, setSelectedHeader] = useState<HeaderDescription | null>(null);
  const [showDescription, setShowDescription] = useState<boolean>(false);
  const [editedDescription, setEditedDescription] = useState<string>("");

  // Workflow editing and applying states
  const [workflowEditing, setWorkflowEditing] = useState<Workflow | null>(null);
  const [workflowApplying, setWorkflowApplying] = useState<Workflow | null>(
    null
  );
  const [applyWorkflowResults, setApplyWorkflowResults] = useState<any[]>([]);

  // Expanded workflow rows (for Agents dropdown)
  const [expandedWorkflowIds, setExpandedWorkflowIds] = useState<Set<number>>(
    new Set()
  );

  // Modal states for Apply flow
  const [applyDialogOpen, setApplyDialogOpen] = useState<boolean>(false);
  const [agentsApplyModalOpen, setAgentsApplyModalOpen] =
    useState<boolean>(false);
  const [processedCsvModalOpen, setProcessedCsvModalOpen] =
    useState<boolean>(false);
  const [applyAgents, setApplyAgents] = useState<Prompt[]>([]);

  const navigate = useNavigate();

  //
  // UPLOAD PROGRESS SIMULATION
  //
  useEffect(() => {
    if (isUploading) {
      const duration = 5000;
      const interval = 50;
      const steps = duration / interval;
      let currentStep = 0;
      const timer = setInterval(() => {
        currentStep++;
        const progress = Math.min((currentStep / steps) * 100, 100);
        setUploadProgress(progress);
        if (progress < 30) {
          setUploadStatusMessage("Analyzing file format...");
        } else if (progress < 60) {
          setUploadStatusMessage("Converting into standard format...");
        } else if (progress < 90) {
          setUploadStatusMessage("Optimizing conversion...");
        } else {
          setUploadStatusMessage("Finalizing...");
        }
        if (progress === 100) {
          clearInterval(timer);
        }
      }, interval);
      return () => clearInterval(timer);
    } else {
      setUploadProgress(0);
      setUploadStatusMessage("");
    }
  }, [isUploading]);

  //
  // FETCH WORKFLOWS & FILES FROM API
  //
  useEffect(() => {
    const fetchWorkflows = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          console.error("No access token found. Please log in.");
          return;
        }
        const response = await axios.get(
          `${API_BASE_URL}/workflow/user/workflows`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (response.data && response.data.workflows) {
          setWorkflows(response.data.workflows);
        }
      } catch (error) {
        console.error("Error fetching workflows:", error);
      }
    };
    fetchWorkflows();
  }, []);

  useEffect(() => {
    const fetchFiles = async () => {
      try {
        const token = localStorage.getItem("token");
        
        if (!token) {
          console.error("No token found.");
          return;
        }

        const response = await axios.get(`${API_BASE_URL}/standard/user/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.data && Array.isArray(response.data)) {
          setFiles(response.data);
        }
      } catch (error) {
        console.error("Error fetching files:", error);
      }
    };
    fetchFiles();
  }, []);

  //
  // FILE UPLOAD HANDLER (for both Edit & Apply flows)
  //
  const handleFileUploaded = async (file: File) => {
    try {
      setIsUploading(true);
      setUploadError("");
      setUploadedFileName(file.name);
      const formData = new FormData();
      formData.append("file", file);
      const token = localStorage.getItem("token");
      // Send the file to the backend API
      const response = await axios.post(
        `${API_BASE_URL}/excel/get-headers`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data && response.data.status === "success") {
        // Log the complete response first
        console.log("API Response:", response.data);
        
        // Store and log the headers
        if (response.data.headers) {
          setHeaders(response.data.headers);
          console.log("Excel Headers:", response.data.headers);
          
          // Fetch header descriptions with AI
          await fetchHeaderDescriptions(file);
        } else {
          console.log("No headers found in response");
        }

        // APPLY FLOW
        if (workflowApplying) {
          setAgentsApplyModalOpen(true);
          setMergedFilePath(response.data.merged_file_path || "");
          setMergedData(response.data.merged_data || []);
          setMergedColumns(response.data.merged_columns || []);
          const applyWorkflowFormData = new FormData();
          applyWorkflowFormData.append("workflow_id", workflowApplying.id);
          applyWorkflowFormData.append(
            "file_path",
            response.data.merged_file_path
          );
          const workFlowApplied = await axios.post(
            `${API_BASE_URL}/excel/get-headers`,
            applyWorkflowFormData,
            {
              headers: {
                Authorization: `Bearer ${localStorage.getItem("token")}`,
                "Content-Type": "multipart/form-data",
              },
            }
          );
          const finalAgents =
            workFlowApplied.data.results &&
              workFlowApplied.data.results.length > 0
              ? workFlowApplied.data.results
              : mockAgents;
          const mappedAgents = finalAgents.map((agentObj: any) => {
            const promptText = Object.keys(agentObj)[0];
            const { data, explanation } = agentObj[promptText];
            return {promptText, data, explanation };
          });

          console.log("Mapped Agents:", mappedAgents);
          setApplyAgents(mappedAgents);
        }
        // EDIT FLOW
        else if (workflowEditing) {
          const standardizedFile: ProcessedFile = {
            fileName: file.name,
            filePath: response.data.merged_file_path,
            data: response.data.merged_data,
            columns: response.data.merged_columns,
            prompts: response.data.prompts || workflowEditing.prompts,
          };
          navigate("/workflow", { state: { processedFile: standardizedFile } });
        }
        // NORMAL FLOW
        else {
          const newFile: FileHistory = {
            id: Date.now(),
            name: file.name,
            type: file.name.split(".").pop() || "",
            status: "converted",
            createdAt: new Date(),
            userId: 1,
          };
          setFiles((prev) => [newFile, ...prev]);
          setMergedFilePath(response.data.merged_file_path || "");
          setMergedData(response.data.merged_data || []);
          setMergedColumns(response.data.merged_columns || []);
          setActiveTab("data");
        }
      } else {
        setUploadError("Unexpected response format from API.");
      }
    } catch (error) {
      console.error("Error uploading file:", error);
      const err = error as AxiosError;
      setUploadError(
        (err.response?.data as any)?.detail ||
        "Failed to process file. Please try again."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelected = (file: File) => {
    handleFileUploaded(file);
  };

  const fetchHeaderDescriptions = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      const token = localStorage.getItem("token");
      
      const response = await axios.post(
        `${API_BASE_URL}/excel/map-headers-with-ai`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data && response.data.status === "success") {
        console.log("Header Mapping Response:", response.data);
        // Update to use header_mapping instead of data
        if (response.data.header_mapping) {
          setHeaderDescriptions(response.data.header_mapping);
        } else {
          console.error("No header_mapping found in response");
        }
      }
    } catch (error) {
      console.error("Error fetching header descriptions:", error);
    }
  };

  const handleDescriptionSave = () => {
    // Update the selected header with the edited description
    const updatedDescriptions = headerDescriptions.map(h => {
      if (h.original_header === selectedHeader?.original_header) {
        return { ...h, description: editedDescription };
      }
      return h;
    });
    
    setHeaderDescriptions(updatedDescriptions);
    setShowDescription(false);
  };

  const handleInfoIconClick = (header: HeaderDescription) => {
    setSelectedHeader(header);
    setEditedDescription(header.description);
    setShowDescription(true);
  };

  const handleWorkflowApply = async (workflow: any) => {
    const formData = new FormData();

    // setWorkflowEditing(workflow);
    setWorkflowApplying(workflow);
    setUploadDialogOpen(true);
  };

  const handleWorkflowEdit = async (workflow: any) => {
    const workFlow = await axios.get(
      `${API_BASE_URL}/workflow/${workflow.id}`,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      }
    );
    localStorage.setItem(
      "workflow",
      JSON.stringify(workFlow.data.pandas_scripts)
    );
    setWorkflowEditing(workflow);
    setUploadDialogOpen(true);
  };

  //
  // HANDLERS FOR NAVIGATION & VIEWING
  //
  const handleViewFile = () => setFileViewerOpen(true);

  const handleAddWorkflow = () => {
    if (!uploadedFileName || mergedData.length === 0 || !mergedFilePath) {
      setUploadError("Please process a file first before creating a workflow");
      return;
    }
    const processedFileData: ProcessedFile = {
      fileName: uploadedFileName,
      filePath: mergedFilePath,
      data: mergedData,
      columns: mergedColumns,
    };
    localStorage.removeItem("workflow");
    navigate("/workflow", { state: { processedFile: processedFileData } });
  };

  const handleDeleteFile = (fileId: number | string) =>
    setFiles((prev) => prev.filter((f) => f.id !== fileId));

  //
  // WORKFLOW ROW EXPANSION (Agents dropdown on click of workflow name)
  //
  const toggleWorkflowExpansion = (workflowId: number) => {
    setExpandedWorkflowIds((prev) => {
      const newSet = new Set(prev);
      newSet.has(workflowId)
        ? newSet.delete(workflowId)
        : newSet.add(workflowId);
      return newSet;
    });
  };

  return (
    <div className="flex flex-col min-h-screen bg-white">
      <Header />
      <main className="flex-grow container mx-auto p-4 pt-8 md:px-6 md:pt-12">
        {/* MAIN DASHBOARD CARD */}
        <div
          className="bg-gradient-to-r from-[#1E54E9] to-[#9C37FD] text-white rounded-lg mb-6 relative overflow-hidden px-[78px] py-8 min-h-[400px]"
          style={{
            backgroundImage: `url(${Frame1000004231})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="flex flex-col md:flex-row justify-between items-center relative z-10">
            <div className="z-10 mb-6 md:mb-0 flex items-center">
              <h1 className="text-[64px] font-[800] leading-[100%] tracking-[0%] font-montserrat">
                Automate
                <br />
                your
                <br />
                workflow
              </h1>
            </div>
            {isUploading ? (
              <div className="bg-indigo-600/30 backdrop-blur-sm border-2 border-dotted border-white rounded-2xl px-[78px] py-8 text-center w-96 h-72 flex flex-col items-center justify-center space-y-4">
                <div className="w-full max-w-xs">
                  <p className="text-white/90 text-base mb-2">
                    {uploadedFileName}
                  </p>
                  <div className="w-full bg-white/20 rounded-full h-2 mb-2 overflow-hidden">
                    <div
                      className="h-full bg-green-400 rounded-full transition-all duration-500 ease-out relative overflow-hidden"
                      style={{ width: `${uploadProgress}%` }}
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer" />
                    </div>
                  </div>
                  <p className="text-white/80 text-sm">{uploadStatusMessage}</p>
                </div>
              </div>
            ) : uploadedFileName && !uploadError ? (
              <div className="z-10 rounded-2xl border-[2px] border-dotted border-white bg-indigo-600/30 backdrop-blur-sm px-[78px] py-8 text-center w-96 h-72 flex flex-col items-center justify-center">
                <div className="text-center">
                  <p className="text-white text-lg font-medium mb-1 overflow-hidden break-words w-full">{uploadedFileName}</p>
                </div>
                <div className="mt-4 bg-green-500/20 rounded-full p-3">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
            ) : (
              <div className="bg-indigo-600/30 backdrop-blur-sm border-2 border-dotted border-white rounded-2xl px-[78px] py-8 text-center w-96 h-72 mt-6 flex flex-col items-center justify-center">
                {uploadError ? (
                  <>
                    <div className="bg-red-100 rounded-full p-6 w-28 h-28 flex items-center justify-center">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="48"
                        height="48"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-red-600"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <line x1="15" y1="9" x2="9" y2="15" />
                        <line x1="9" y1="9" x2="15" y2="15" />
                      </svg>
                    </div>
                    <p className="text-white/90 text-base">Upload Error</p>
                    <p className="text-white/80 text-sm">{uploadError}</p>
                    <button
                      className="bg-white hover:bg-white/90 text-gray-700 px-6 py-1.5 rounded-md text-sm font-medium"
                      onClick={() => {
                        setUploadError("");
                        setUploadDialogOpen(true);
                      }}
                    >
                      Try Again
                    </button>
                  </>
                ) : (
                  <>
                    <div className="bg-white/90 rounded-full p-6 w-28 h-28 flex items-center justify-center">
                      <UploadIcon className="h-16 w-16 text-blue-600" />
                    </div>
                    <p className="text-white/90 text-base">
                      Drag and Drop your Excel file
                    </p>
                    <p className="text-white/80 text-sm">or</p>
                    <button
                      className="bg-white hover:bg-white/90 text-gray-700 p-2 rounded-lg text-sm font-medium w-[244px] h-[41px] flex items-center justify-center gap-2"
                      onClick={() => setUploadDialogOpen(true)}
                    >
                      Browse
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Headers Table Section */}
        {headers.length > 0 && (
          <div className="bg-white shadow-md rounded-lg p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4">Excel Headers</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full border text-left">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="py-2 px-3 border-b">#</th>
                    <th className="py-2 px-3 border-b">Original Header</th>
                    <th className="py-2 px-3 border-b">Description</th>
                    <th className="py-2 px-3 border-b">Actions</th>
                  </tr>
                </thead>
                <tbody>
                {Array.isArray(headerDescriptions) && headerDescriptions.length > 0 ? (
                    headerDescriptions.map((header, idx) => (
                      <tr
                        key={idx}
                        className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
                      >
                        <td className="py-2 px-3 border-b">{idx + 1}</td>
                        <td className="py-2 px-3 border-b">{header.original_header}</td>
                        <td className="py-2 px-3 border-b">
                          {(() => {
                            // Remove header name prefix from description if present
                            let description = header.description;
                            
                            // Common patterns to check
                            const patterns = [
                              // With quotes and colon
                              new RegExp(`^"${header.original_header}":\s*`, 'i'),
                              // Just header name with colon
                              new RegExp(`^${header.original_header}:\s*`, 'i'),
                              // Header name followed by "is" or "refers to"
                              new RegExp(`^${header.original_header}\s+(is|refers to)\s+`, 'i'),
                              // "The header.original_header" pattern
                              new RegExp(`^The\s+${header.original_header}\s+`, 'i')
                            ];
                            
                            // Try each pattern
                            for (const pattern of patterns) {
                              if (pattern.test(description)) {
                                description = description.replace(pattern, '');
                                // Capitalize first letter after removal
                                description = description.charAt(0).toUpperCase() + description.slice(1);
                                break;
                              }
                            }
                            
                            // Truncate if needed
                            return description.length > 50 
                              ? `${description.substring(0, 50)}...` 
                              : description;
                          })()}
                        </td>
                        <td className="py-2 px-3 border-b">
                          <button 
                            onClick={() => handleInfoIconClick(header)}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            <Search className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    headers.map((header, idx) => (
                      <tr
                        key={idx}
                        className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}
                      >
                        <td className="py-2 px-3 border-b">{idx + 1}</td>
                        <td className="py-2 px-3 border-b">{header}</td>
                        <td className="py-2 px-3 border-b">No description available</td>
                        <td className="py-2 px-3 border-b">-</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* HISTORY SECTION
        <div>
          <h2 className="text-xl font-semibold mb-4">History</h2>
          <div className="mb-6">
            <div className="flex space-x-4 mb-4">
              <button
                onClick={() => setActiveTab("data")}
                className={`w-32 py-2 text-sm font-semibold rounded-md transition-colors text-center ${activeTab === "data"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-gray-100 text-black hover:bg-gray-200"
                  }`}
              >
                Data
              </button>
              <button
                onClick={() => setActiveTab("workflow")}
                className={`w-32 py-2 text-sm font-semibold rounded-md transition-colors text-center ${activeTab === "workflow"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-gray-100 text-black hover:bg-gray-200"
                  }`}
              >
                Workflow
              </button>
            </div>
            {/* DATA TAB */}
            
      </main>

      {/* FILE UPLOAD DIALOG (for both Edit & Apply flows) */}
      <FileUploadDialog
        open={uploadDialogOpen || applyDialogOpen}
        onOpenChange={(val: any) => {
          if (!val) {
            setUploadDialogOpen(false);
            setApplyDialogOpen(false);
            setWorkflowEditing(null);
            setWorkflowApplying(null);
          }
        }}
        onFileSelected={handleFileSelected}
      />

      {/* FILE VIEWER */}
      <FileViewer
        open={fileViewerOpen}
        onClose={() => setFileViewerOpen(false)}
        fileName={uploadedFileName}
        data={mergedData.length > 0 ? mergedData : null}
        columns={mergedColumns.length > 0 ? mergedColumns : null}
      />

      {/* AGENTS APPLY MODAL (Generate PPT button added here) */}
      <AgentsApplyModal
        open={agentsApplyModalOpen}
        onClose={() => setAgentsApplyModalOpen(false)}
        agents={applyAgents}
        onViewCsv={(idx: number) => {
          setSelectedAgentIndex(idx);
          setProcessedCsvModalOpen(true);
        }}
      />

      {/* PROCESSED CSV MODAL (Generate PPT button removed) */}
      <ProcessedCsvModal
        open={processedCsvModalOpen}
        onClose={() => setProcessedCsvModalOpen(false)}
        selectedAgent={
          selectedAgentIndex !== null ? applyAgents[selectedAgentIndex] : applyAgents[0]
        }
      />

      {/* Header Description Modal */}
      {showDescription && selectedHeader && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-[600px] max-h-[500px] overflow-y-auto rounded-md p-4 shadow-lg">
            <div className="flex justify-between items-center mb-4">
              <h2 className="font-semibold text-lg">Header Description</h2>
              <button onClick={() => setShowDescription(false)} className="text-gray-500 hover:text-black">
                X
              </button>
            </div>

            <div className="mb-4">
              <p className="text-sm font-medium mb-1">Original Header:</p>
              <p className="text-base bg-gray-100 p-2 rounded">{selectedHeader.original_header}</p>
            </div>

            <div className="mb-4">
              <p className="text-sm font-medium mb-1">Description:</p>
              <textarea
                className="w-full border rounded p-2 min-h-[120px]"
                value={editedDescription}
                onChange={(e) => setEditedDescription(e.target.value)}
                placeholder="Enter a description for this header"
              />
              <p className="text-xs text-gray-500 mt-1">
                <strong>Note:</strong> No need to include the header name in your description.
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Edit the description to better match your understanding of this header.
              </p>
            </div>

            {selectedHeader.columns_required && selectedHeader.columns_required.length > 0 && (
              <div className="mb-4">
                <p className="text-sm font-medium mb-1">Required Columns:</p>
                <div className="bg-gray-50 p-2 rounded border">
                  {selectedHeader.columns_required.map((column, idx) => (
                    <span key={idx} className="inline-block bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded mr-2 mb-2">
                      {column}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  These columns may be required to compute or derive this header value.
                </p>
              </div>
            )}

            <div className="mt-4 flex justify-end space-x-2">
              <button
                onClick={() => setShowDescription(false)}
                className="bg-gray-200 hover:bg-gray-300 px-3 py-1 rounded"
              >
                Cancel
              </button>
              <button
                onClick={handleDescriptionSave}
                className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Setup;
function jwt_decode(token: string) {
  throw new Error("Function not implemented.");
}