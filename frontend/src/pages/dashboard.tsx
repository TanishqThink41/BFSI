import React, { useState, useEffect, FC, Fragment } from "react";
import { useNavigate } from "react-router-dom";
import axios, { AxiosError } from "axios";
import { Header } from "@/components/layout/header";
import { DragDropUpload } from "@/components/ui/drag-drop-upload";
import { FileIcon, Trash2, MoreVertical, Eye, Edit, Play } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UploadIcon } from "@/components/icons/UploadIcon";
import Frame1000004231 from "@/assets/Frame1000004231.jpg";
import { FileUploadDialog } from "@/components/file-upload-dialog";
import { FileViewer } from "@/components/file-viewer";
import ProcessedCsvModal from "@/components/Dashboard/ProcessedCsvModal";
import AgentsApplyModal from "@/components/Dashboard/AgentsApplyModal";

// API base URL configuration
const API_BASE_URL = "";

//
// INTERFACES
//
interface Prompt {
  id?: number;
  name?: string;
  promptText?: string;
  pandasCode?: string;
  explanation?: string;
  data?: any;
}

interface Workflow {
  id: number;
  workflow_name: string;
  createdAt?: string;
  prompts?: Prompt[];
}

interface FileHistory {
  id: number | string;
  file_name: string;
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

//
// MAIN DASHBOARD COMPONENT
//
const Dashboard: FC = () => {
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

  // Workflow editing and applying states
  const [workflowEditing, setWorkflowEditing] = useState<Workflow | null>(null);
  const [workflowApplying, setWorkflowApplying] = useState<Workflow | null>(
    null
  );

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
        const response = await axios.get(`/workflow/user/workflows`, {
          headers: { Authorization: `Bearer ${token}` },
        });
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
    
        const response = await axios.get(`/standard/user/me`, {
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
        `/standard/intelligent-excel-merger`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data && response.data.status === "success") {
        // APPLY FLOW
        if (workflowApplying) {
          setAgentsApplyModalOpen(true);
          setMergedFilePath(response.data.merged_file_path || "");
          setMergedData(response.data.merged_data || []);
          setMergedColumns(response.data.merged_columns || []);
          const applyWorkflowFormData = new FormData();
          applyWorkflowFormData.append(
            "workflow_id",
            workflowApplying.id.toString()
          );
          applyWorkflowFormData.append(
            "file_path",
            response.data.merged_file_path
          );
          const workFlowApplied = await axios.post(
            `/workflow/apply-workflow`,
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
              : null;
          const mappedAgents = finalAgents.map((agentObj: any) => {
            const promptText = Object.keys(agentObj)[0];
            const { data, explanation, num_rows1, num_rows2 } = agentObj[promptText];
            return {
              promptText,
              data,
              explanation,
              initial_data_count: num_rows1,
              generated_data_count: num_rows2
            };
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
            file_name: file.name,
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

  const handleWorkflowApply = async (workflow: any) => {
    const formData = new FormData();

    // setWorkflowEditing(workflow);
    setWorkflowApplying(workflow);
    setUploadDialogOpen(true);
  };

  const handleWorkflowEdit = async (workflow: any) => {
    const workFlow = await axios.get(
      `/workflow/${workflow.id}`,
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
              <DragDropUpload
                onFileUploaded={handleFileUploaded}
                onViewFile={handleViewFile}
                onAddWorkflow={handleAddWorkflow}
                selectedFileName={uploadedFileName}
              />
            ) : (
              <div className="bg-indigo-600/30 backdrop-blur-sm border-2 border-dotted border-white rounded-2xl px-[78px] py-8 text-center w-96 h-72 mt-6 flex flex-col items-center justify-center space-y-4">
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

        {/* HISTORY SECTION */}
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
            {activeTab === "data" && (
              <div className="overflow-x-auto">
                {files.length > 0 ? (
                  <table className="w-full border-collapse bg-gray-50">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="py-3 px-4 text-left font-medium text-gray-500 w-12">
                          #
                        </th>
                        <th className="py-3 px-4 text-left font-medium text-gray-500">
                          File Name
                        </th>
                        <th className="py-3 px-4 text-left font-medium text-gray-500">
                          Date
                        </th>
                        <th className="py-3 px-4 text-left font-medium text-gray-500 w-16">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {files.map((file, index) => (
                        <tr
                          key={file.id}
                          className="border-b border-gray-200 hover:bg-gray-100"
                        >
                          <td className="py-3 px-4 text-gray-700">
                            {index + 1}.
                          </td>
                          <td className="py-3 px-4 text-gray-700 flex items-center">
                            <div className="flex-shrink-0 w-5 h-5 bg-green-600 rounded-sm flex items-center justify-center mr-2">
                              <FileIcon className="h-3.5 w-3.5 text-white" />
                            </div>
                            <span>{file.file_name}</span>
                          </td>
                          <td className="py-3 px-4 text-gray-500 text-sm">
                            <span>{file?.createdAt?.toDateString()}</span>
                          </td>
                          <td className="py-3 px-4">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button className="text-gray-400 hover:text-gray-600 focus:outline-none">
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => {
                                    setUploadedFileName(file.file_name);
                                    setFileViewerOpen(true);
                                  }}
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  <span>View</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    setWorkflowApplying(
                                      file as unknown as Workflow
                                    );
                                    setApplyDialogOpen(true);
                                  }}
                                >
                                  <Play className="h-4 w-4 mr-2" />
                                  <span>Apply</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => {
                                    setWorkflowEditing(
                                      file as unknown as Workflow
                                    );
                                    setUploadDialogOpen(true);
                                  }}
                                >
                                  <Edit className="h-4 w-4 mr-2" />
                                  <span>Edit</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDeleteFile(file.id)}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  <span>Delete</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="py-8 text-center text-gray-500">
                    No files have been processed yet. Upload an Excel file to
                    start.
                  </div>
                )}
              </div>
            )}

            {/* WORKFLOW TAB */}
            {activeTab === "workflow" && (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="py-3 px-4 text-left font-medium text-gray-500 w-12">
                        #
                      </th>
                      <th className="py-3 px-4 text-left font-medium text-gray-500">
                        Workflow Name
                      </th>
                      <th className="py-3 px-4 text-left font-medium text-gray-500">
                        Date
                      </th>
                      <th className="py-3 px-4 text-left font-medium text-gray-500 w-24">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {workflows.map((workflow, index) => {
                      const isExpanded = expandedWorkflowIds.has(workflow.id);
                      return (
                        <>
                          <tr key={`main-${workflow.id}`} className={index % 2 === 0 ? "bg-gray-50" : ""}>
                            <td className="py-3 px-4 text-gray-700">
                              {index + 1}.
                            </td>
                            <td className="py-3 px-4 text-gray-700">
                              <span
                                className="underline cursor-pointer hover:text-blue-600"
                                onClick={() =>
                                  toggleWorkflowExpansion(workflow.id)
                                }
                              >
                                {workflow.workflow_name}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-gray-500 text-sm">
                              {workflow.createdAt
                                ? new Date(
                                  workflow.createdAt
                                ).toLocaleDateString("en-GB")
                                : ""}
                            </td>
                            <td className="py-3 px-4">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="text-gray-400 hover:text-gray-600 focus:outline-none">
                                    <MoreVertical className="h-4 w-4" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() => {
                                      handleWorkflowApply(workflow);
                                    }}
                                  >
                                    <Play className="h-4 w-4 mr-2" />
                                    <span>Apply</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => {
                                      handleWorkflowEdit(workflow);
                                    }}
                                  >
                                    <Edit className="h-4 w-4 mr-2" />
                                    <span>Edit</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem>
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    <span>Delete</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`expanded-${workflow.id}`}>
                              <td colSpan={4} className="bg-gray-100">
                                <div className="p-4">
                                  <h3 className="font-semibold text-lg mb-4">
                                    Agents
                                  </h3>
                                  {/* Scrollable container for agents */}
                                  <div className="space-y-4 max-h-[500px] overflow-y-auto">
                                    {(applyAgents.length > 0
                                      ? applyAgents
                                      : null
                                    ).map((prompt, idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-start gap-4 p-4 bg-white rounded-xl shadow hover:shadow-lg transition"
                                      >
                                        <div>
                                          <h4 className="text-base font-medium">
                                            {idx + 1}.{" "}
                                            {prompt.name || prompt.promptText}
                                          </h4>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* FILE UPLOAD DIALOG (for both Edit and Apply flows) */}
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
      {processedCsvModalOpen && (
        <ProcessedCsvModal
          onClose={() => {
            setProcessedCsvModalOpen(false);
          }}
          selectedAgent={applyAgents[selectedAgentIndex]}
        />
      )}
    </div>
  );
};

export default Dashboard;
function jwt_decode(token: string) {
  throw new Error("Function not implemented.");
}
