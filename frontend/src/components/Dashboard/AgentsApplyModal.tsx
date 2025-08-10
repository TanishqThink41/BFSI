import { FC, useState, useEffect, useRef } from "react";
import axios from "axios";
import { Eye, FileText, Settings, FilePlus2, Loader, Check, AlertTriangle, ArrowRight } from "lucide-react";

interface Prompt {
  id?: number;
  name?: string;
  promptText?: string;
  pandasCode: string;
}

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

  const [generatedData, setGeneratedData] = useState<any>([]);
  const [loading, setLoading] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<
    Array<"pending" | "processing" | "completed" | "error">
  >([]);
  const [error, setError] = useState<string | null>(null);

  // Set initial processing status only when first opened
  useEffect(() => {
    if (open && processingStatus.length === 0) {
      setProcessingStatus(Array(agents.length).fill("pending"));
      setError(null);
    }
  }, [open, agents.length]);

  const convertCsvToJson = (csvData: string) => {
    const lines = csvData.split("\n");
    const headers = lines[0].split(",");
    const data = lines.slice(1);

    return data.map((row) => {
      const values = row.split(",");
      const obj: Record<string, string> = {};
      headers.forEach((header, index) => {
        obj[header] = values[index];
      });
      return obj;
    });
  };

  const convertAgentsForApi = (agents: any) => {
    return agents.map((agent: any) => ({
      prompt: agent.promptText || "",
      initial_data_count: agent.initial_data_count,
      generated_data_count: agent.generated_data_count,
      generated_data:
        typeof agent.data === "object"
          ? convertCsvToJson(JSON.stringify(agent.data))
          : convertCsvToJson(agent.data),
    }));
  };

  // Get agent display name helper function
  const getAgentDisplayName = (agent: Prompt, index: number) => {
    if (agent.name) return agent.name;
    if (agent.promptText) return agent.promptText;
    return `Agent ${index + 1}`;
  };

  const handlePptGeneration = async () => {
    setLoading(true);
    setError(null);
    
    // Create a copy of the current status to preserve completed states
    const currentStatus = [...processingStatus];
    
    // Only reset pending statuses, keep completed ones
    const updatedStatus = currentStatus.map(status => 
      status === "completed" ? "completed" : "pending"
    );
    setProcessingStatus(updatedStatus);
    
    try {
      const transformedAgents = convertAgentsForApi(agents);
      
      // Create an AbortController for the request
      const controller = new AbortController();
      const { signal } = controller;
      
      // Process agents sequentially with synchronized timing
      const processingTime = 1200; // Consistent timing for each agent
      const transitionDelay = 300; // Consistent delay between transitions
      
      // Find the first non-completed agent to start processing from
      const firstPendingIndex = updatedStatus.findIndex(status => status === "pending");
      
      if (firstPendingIndex >= 0) {
        // Process only pending agents
        for (let i = firstPendingIndex; i < agents.length; i++) {
          // Skip already completed agents
          if (updatedStatus[i] === "completed") continue;
          
          // Update status to show current agent processing
          const newStatus = [...updatedStatus];
          // newStatus[i] = "processing"; // Uncommented this line to show processing state
          setProcessingStatus(newStatus);
          
          // Consistent processing time for each agent
          await new Promise(resolve => setTimeout(resolve, processingTime));
          
          // Mark current agent as completed and ensure it stays completed
          newStatus[i] = "completed";
          setProcessingStatus([...newStatus]);
          
          // Update the working copy of statuses
          updatedStatus[i] = "completed";
          
          // Add a consistent delay between agent transitions
          if (i < agents.length - 1 && updatedStatus[i+1] !== "completed") {
            await new Promise(resolve => setTimeout(resolve, transitionDelay));
          }
        }
      }
      
      // Make the actual API call (in real implementation, this would be integrated with the above loop)
      const response = await axios.post(
        "llm-graph-generator/generate-pie-chart-data",
        transformedAgents,
        {
          headers: { "Content-Type": "application/json" },
          signal,
        }
      );
      
      setGeneratedData(response.data);
    } catch (error: any) {
      console.error("Error generating PPT:", error);
      setError(error.message || "Failed to generate PPT. Please try again.");
      
      // Mark agents with error status, but preserve completed ones
      const errorStatus = [...processingStatus];
      // Find the first processing agent and mark it as error
      const processingIndex = errorStatus.findIndex(status => status === "processing");
      if (processingIndex >= 0) {
        errorStatus[processingIndex] = "error";
        setProcessingStatus(errorStatus);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleViewPpt = () => {
    localStorage.setItem("pptData", JSON.stringify(generatedData));
    window.open("/presentation", "_blank");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 transition-opacity duration-300">
      <div className="bg-white dark:bg-gray-800 w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg shadow-2xl relative animate-fadeIn">
        <div className="sticky top-0 bg-white dark:bg-gray-800 z-10 border-b dark:border-gray-700 p-4 flex justify-between items-center">
          <h2 className="font-semibold text-2xl flex items-center gap-2 text-gray-800 dark:text-gray-200">
            <FileText className="h-5 w-5 text-blue-500" /> Agent Processing
          </h2>
          <button 
            onClick={onClose} 
            className="text-gray-500 hover:text-black dark:hover:text-white bg-gray-100 dark:bg-gray-700 rounded-full p-1 transition-colors"
            aria-label="Close"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4 space-y-2">
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-4 text-red-700 rounded">
              <div className="flex items-center">
                <AlertTriangle className="h-5 w-5 mr-2" />
                <p>{error}</p>
              </div>
            </div>
          )}

          <div className="space-y-1">
            {agents.map((agent, idx) => (
              <div key={agent.id ?? idx} className="relative">
                {/* Agent card */}
                <div className="bg-white dark:bg-gray-700 border dark:border-gray-600 rounded-lg shadow-sm overflow-hidden">
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 max-w-3/4 overflow-hidden">
                        <div className={`flex-shrink-0 flex items-center justify-center h-6 w-6 rounded-full text-white
                          ${processingStatus[idx] === "completed" ? "bg-green-500" : 
                            processingStatus[idx] === "processing" ? "bg-blue-500" : 
                            processingStatus[idx] === "error" ? "bg-red-500" : 
                            "bg-gray-300"}`}
                        >
                          {processingStatus[idx] === "completed" ? (
                            <Check className="h-4 w-4" />
                          ) : processingStatus[idx] === "processing" ? (
                            <Loader className="h-4 w-4 animate-spin" />
                          ) : processingStatus[idx] === "error" ? (
                            <AlertTriangle className="h-4 w-4" />
                          ) : (
                            <span className="text-xs font-bold">{idx + 1}</span>
                          )}
                        </div>
                        
                        <span className={`flex-shrink-0 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium
                          ${processingStatus[idx] === "completed" ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" : 
                            processingStatus[idx] === "processing" ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" : 
                            processingStatus[idx] === "error" ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" : 
                            "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"}`}>
                          {processingStatus[idx] === "completed" ? "Completed" : 
                            processingStatus[idx] === "processing" ? "Processing" : 
                            processingStatus[idx] === "error" ? "Error" : "Pending"}
                        </span>
                        
                        <div className="flex items-center overflow-hidden">
                          <Settings className="flex-shrink-0 h-4 w-4 text-blue-500 mr-2" />
                          <div className="overflow-hidden">
                            <span className="font-medium text-gray-800 dark:text-gray-200 truncate block">
                              Agent {idx + 1}: {getAgentDisplayName(agent, idx)}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <button
                        className="flex-shrink-0 text-sm bg-gray-100 dark:bg-gray-600 hover:bg-gray-200 dark:hover:bg-gray-500 text-gray-700 dark:text-gray-200 px-3 py-1 rounded-md flex items-center gap-1 transition-colors"
                        onClick={() => onViewCsv(idx)}
                      >
                        <Eye className="h-4 w-4" /> View CSV
                      </button>
                    </div>
                  </div>
                </div>
                
                {/* Professional connector between agents - only visible between agents */}
                {idx < agents.length - 1 && (
                  <div className="flex justify-center my-1 relative">
                    <div className="w-1 h-6 bg-gradient-to-b from-blue-500 to-blue-300 rounded"></div>
                    <div className={`absolute top-6 left-1/2 transform -translate-x-1/2 w-8 h-8 flex items-center justify-center rounded-full border-2 
                      ${(processingStatus[idx] === "completed") 
                        ? "border-green-500 bg-white dark:bg-gray-800 text-green-500" 
                        : "border-gray-300 bg-white dark:bg-gray-800 text-gray-300"}`}>
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="border-t dark:border-gray-700 pt-4 flex flex-wrap gap-3 items-center justify-between mt-4">
            <div>
              {loading && (
                <span className="text-sm text-gray-600 dark:text-gray-400 flex items-center gap-2">
                  <Loader className="h-4 w-4 animate-spin" />
                  Processing agents and generating presentation...
                </span>
              )}
            </div>
            
            <div className="flex gap-3">
              <button
                className="bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 px-5 py-2 rounded-md hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                onClick={onClose}
                disabled={loading}
              >
                Cancel
              </button>
              
              <button
                className={`bg-blue-600 text-white px-5 py-2 rounded-md flex items-center gap-2 transition-colors ${
                  loading ? "opacity-75 cursor-not-allowed" : "hover:bg-blue-700"
                }`}
                onClick={handlePptGeneration}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : generatedData.length === 0 ? (
                  <>
                    <FilePlus2 className="h-4 w-4" />
                    Generate PPT
                  </>
                ) : (
                  <>
                    <FilePlus2 className="h-4 w-4" />
                    Regenerate PPT
                  </>
                )}
              </button>
              
              {generatedData.length > 0 && (
                <button
                  className="bg-green-600 text-white px-5 py-2 rounded-md hover:bg-green-700 transition-colors flex items-center gap-2"
                  onClick={handleViewPpt}
                >
                  <Eye className="h-4 w-4" />
                  View PPT
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentsApplyModal;