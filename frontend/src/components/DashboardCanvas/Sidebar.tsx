import React, { useState } from "react";
import { Database, Bot, BarChart } from "lucide-react";
import axios from "axios";

interface SidebarProps {
  onDragStart: (event: React.DragEvent<HTMLDivElement>, nodeType: string) => void;
  getNodesData: () => any[]; 
  workflowName: string;
}

const Sidebar: React.FC<SidebarProps> = ({ onDragStart, getNodesData, workflowName }) => {
  const [showToast, setShowToast] = useState(false);
  const API_BASE_URL = "";

  const handleSave = async() => {
    // Get data from all nodes
    const workflowData = getNodesData();

    const simplifiedProcessingNodes = workflowData
  .filter(node => node.type === "processingNode")
  .map(node => ({
    script: node.data?.generatedCode || "",
    name: node.data?.prompt || "",
    explanation: node.data?.explanation || "",
  }));

    // Save the data to localStorage
    localStorage.setItem("workflow", JSON.stringify(simplifiedProcessingNodes));
    const token = localStorage.getItem("token");
    const formData = new FormData();
    formData.append("workflow_name", workflowName);
    formData.append("pandas_scripts", JSON.stringify(simplifiedProcessingNodes));


    const response = await axios.post(
      `/workflow/create`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Show success toast
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  return (
    <div className="w-1/5 p-4 flex flex-col h-full relative bg-gray-50 border-r shadow-md">
      <div className="flex-grow">
        <p className="font-semibold text-gray-700 mb-3">Drag to Add:</p>

         {/* <div
          className="p-2 bg-white border rounded shadow cursor-grab hover:shadow-md transition-transform transform hover:scale-105 flex items-center gap-2"
          draggable
          onDragStart={(event) => onDragStart(event, "fileNode")}
        >
          <Database className="w-5 h-5 text-blue-500" />
          Add Data
        </div> */}

        <div
          className="p-2 mt-3 bg-white border rounded shadow cursor-grab hover:shadow-md transition-transform transform hover:scale-105 flex items-center gap-2"
          draggable
          onDragStart={(event) => onDragStart(event, "processingNode")}
        >
          <Bot className="w-5 h-5 text-green-500" />
          Add Agent
        </div>

        <div
          className="p-2 mt-3 bg-white border rounded shadow cursor-grab hover:shadow-md transition-transform transform hover:scale-105 flex items-center gap-2"
          draggable
          onDragStart={(event) => onDragStart(event, "reportingNode")}
        >
          <BarChart className="w-5 h-5 text-purple-500" />
          Add Reporting Agent
        </div>
      </div>

      <button
        onClick={handleSave}
        className="w-full p-3 bg-blue-500 text-white font-semibold rounded-md hover:bg-blue-600 transition-colors mt-4 shadow-lg"
      >
        Save Workflow
      </button>

      {showToast && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-green-500 text-white px-4 py-2 rounded-md shadow-lg transition-opacity opacity-100 animate-fadeIn">
          ✅ Workflow saved successfully!
        </div>
      )}
    </div>
  );
};

export default Sidebar;
