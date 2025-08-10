import React, { useState, useEffect, memo } from "react";
import { useNavigate } from "react-router-dom";
import { Handle, Position, NodeProps, useReactFlow } from "reactflow";
import axios from "axios";
import { BarChart, X } from "lucide-react";

const ReportingNode: React.FC<NodeProps> = ({ id, data }) => {
  const [loading, setLoading] = useState(false);
  const [generatedData, setGeneratedData] = useState<any>([]);
  const navigate = useNavigate();
  const { getNodes, getEdges } = useReactFlow();

  useEffect(() => {
    console.log("ReportingNode data updated:", data);
  }, [data]);

  const handleViewPpt = () => {
    localStorage.setItem("pptData", JSON.stringify(generatedData));
    window.open("/presentation", "_blank");
  };

  const handleGeneratePPT = async () => {
    const nodes = getNodes();
    const edges = getEdges();

    // Filter nodes that are connected to the current ReportingNode
    const connectedNodes = nodes.filter((node) =>
      edges.some(
        (edge) =>
          (edge.source === id && edge.target === node.id) ||
          (edge.target === id && edge.source === node.id)
      )
    );

    const extractedData = connectedNodes.map((node) => {
      const nodeData = node.data || {};
      const prompt = nodeData.prompt || "";
      const initial_data_count = nodeData.totalRows || 0;
      const generated_data = (nodeData.processedData || []).slice(0, 7);
      const generated_data_count = (nodeData.processedData || []).length;

      return {
        prompt,
        initial_data_count,
        generated_data,
        generated_data_count,
      };
    });

    console.log("Formatted connected node data:", extractedData);

    setLoading(true);

    try {
      const response = await axios.post(
        "/llm-graph-generator/generate-pie-chart-data",
        extractedData,
        {
          headers: { "Content-Type": "application/json" },
        }
      );
      const pptData = response.data;
      console.log("PPT data received:", pptData);
      setGeneratedData(pptData);
      data.updateNodeData(id, { reportGenerated: true });
    } catch (error) {
      console.error("Error generating PPT:", error);
      alert("Failed to generate PPT. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 bg-white border-l-4 rounded-lg shadow-md w-64 border-purple-500 relative">
      <button
        onClick={() => data.deleteNode(id)}
        className="absolute -top-2 -right-2 p-1 bg-red-500 rounded-full text-white hover:bg-red-600 transition-colors z-50"
      >
        <X className="h-4 w-4" />
      </button>
      <Handle type="target" position={Position.Left} isConnectable={true} />
      <Handle type="source" position={Position.Right} isConnectable={true} />

      <div className="flex items-center gap-2 mb-4">
        <BarChart className="w-5 h-5 text-blue-500" />
        <span className="font-medium">Reporting Agent</span>
      </div>
      {generatedData.length > 0 ? (
        <div className="flex justify-around w-full">
          <button onClick={handleGeneratePPT} disabled={loading}
          className="bg-blue-500 text-white rounded p-2 hover:bg-blue-600 transition-colors disabled:bg-blue-300">
            Regenerate
          </button>
          <button onClick={handleViewPpt} 
          className="bg-green-500 text-white rounded p-2 hover:bg-green-600 transition-colors disabled:bg-green-300">View PPT</button>
        </div>
      ) : (
        <button
          onClick={handleGeneratePPT}
          disabled={loading}
          className="w-full bg-blue-500 text-white rounded py-2 hover:bg-blue-600 transition-colors disabled:bg-blue-300"
        >
          {loading ? "Generating..." : "Generate PPT"}
        </button>
      )}
    </div>
  );
};

ReportingNode.displayName = "ReportingNode";

export default ReportingNode;
