import React, { useState, useCallback, useEffect, useRef } from "react";
import { ArrowLeft, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import ReactFlow, {
  Background,
  addEdge,
  useEdgesState,
  useNodesState,
  Connection,
  Node,
  Edge,
  applyNodeChanges,
  NodeChange,
  applyEdgeChanges,
  EdgeChange,
} from "reactflow";
import "reactflow/dist/style.css";
import { useAuth } from "@/hooks/use-auth";
import { nanoid } from "nanoid";
import Sidebar from "@/components/DashboardCanvas/Sidebar";
import FileNode from "@/components/DashboardCanvas/FileNode";
import ProcessingNode from "@/components/DashboardCanvas/ProcessingNode";
import ReportingNode from "@/components/DashboardCanvas/ReportingNode";
import { useNavigate, useLocation } from "react-router-dom";
import PptxGenJS from "pptxgenjs";

// Register the custom node types
const nodeTypes = {
  fileNode: FileNode,
  processingNode: ProcessingNode,
  reportingNode: ReportingNode,
};

const defaultEdgeOptions = {
  style: { stroke: "#555" },
  type: "default",
  animated: true,
};

// Define an interface for the processed file coming from location.state
interface ProcessedFile {
  fileName: string;
  filePath: string;
  data: any;
  columns: any;
  prompts?: {
    name?: string;
    promptText?: string;
    pandasCode: string;
  }[];
}

const DashboardCanvas: React.FC = () => {
  const { user, logoutMutation } = useAuth();
  const [nodes, setNodes] = useNodesState<Node[]>([]);
  const [edges, setEdges] = useEdgesState<Edge[]>([]);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const fileNodeRef = useRef<string | null>(null);

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      setEdges((eds) => applyEdgeChanges(changes, eds));
    },
    [setEdges]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      setNodes((nds) => applyNodeChanges(changes, nds));
    },
    [setNodes]
  );
  const [workflowName, setWorkflowName] = useState<string>("New Workflow");
  const navigate = useNavigate();
  const location = useLocation();

  const handleUserLogOut = () => {
    if (user) {
      logoutMutation.mutate();
    }
    navigate("/auth");
  };

  // Extract processed file data from navigation state.
  const processedFile: ProcessedFile | undefined = location.state?.processedFile;

  // Function to update a node's data.
  const updateNodeData = (id: string, newData: any) => {
    setNodes((nds) =>
      nds.map((node) =>
        node.id === id ? { ...node, data: { ...node.data, ...newData } } : node
      )
    );
  };

  // Function to delete a node.
  const deleteNode = useCallback(
    (nodeId: string) => {
      setNodes((nds) => nds.filter((node) => node.id !== nodeId));
      setEdges((eds) =>
        eds.filter((edge) => edge.source !== nodeId && edge.target !== nodeId)
      );
      
      // If deleting the file node, update the reference
      if (fileNodeRef.current === nodeId) {
        fileNodeRef.current = null;
      }
    },
    [setNodes, setEdges]
  );

  // Handle connecting nodes.
  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) => addEdge(params, eds));
      
      // When making a connection, find the source node data
      const sourceNode = nodes.find((n) => n.id === params.source);
      const targetNode = nodes.find((n) => n.id === params.target);
      
      // If source is a file node, update the target with file data
      if (sourceNode?.type === 'fileNode' && sourceNode?.data?.file && targetNode) {
        updateNodeData(params.target!, { 
          file: sourceNode.data.file,
          hasFileConnection: true 
        });
      }
    },
    [nodes, updateNodeData]
  );

  // Function to propagate file data to connected nodes
  const propagateFileData = useCallback(() => {
    // Find the file node
    const fileNode = nodes.find(node => node.type === 'fileNode');
    if (!fileNode || !fileNode.data.file) return;

    // Find all connections from the file node
    const connections = edges.filter(edge => edge.source === fileNode.id);
    
    // Update all connected processing nodes with the file data
    connections.forEach(connection => {
      updateNodeData(connection.target, { 
        file: fileNode.data.file,
        hasFileConnection: true 
      });
    });
  }, [nodes, edges, updateNodeData]);

  // Handle dragging nodes from sidebar.
  const onDragStart = (
    event: React.DragEvent<HTMLDivElement>,
    nodeType: string
  ) => {
    event.dataTransfer.setData("application/reactflow", nodeType);
    event.dataTransfer.effectAllowed = "move";
  };

  // Handle dropping nodes onto the canvas.
  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/reactflow");
    const position = { x: event.clientX - 100, y: event.clientY - 50 };

    if (!type) return;

    const newNode: Node = {
      id: nanoid(),
      type,
      position,
      data: { 
        updateNodeData, 
        deleteNode,
        hasFileConnection: false 
      },
    };

    // If it's a file node, store its ID reference
    if (type === 'fileNode') {
      fileNodeRef.current = newNode.id;
    }

    setNodes((nds) => [...nds, newNode]);
  };

  // Helper to get nodes data for sidebar export.
  const getNodesData = () => {
    return nodes.map((node) => ({
      id: node.id,
      type: node.type,
      data: node.data,
    }));
  };

  // NEW: Generate PPT using only processing nodes data
  const handleGeneratePPT = async () => {
    // Filter only processing nodes that are on the canvas
    const processingNodesData = nodes.filter(node => node.type === "processingNode");

    let pptx = new PptxGenJS();
    
    // Add a title slide
    let slide = pptx.addSlide();
    slide.addText(workflowName, { x: 1, y: 1, fontSize: 24, bold: true });

    // For each processing node, add a slide with its type and data
    processingNodesData.forEach((node, index) => {
      let slide = pptx.addSlide();
      slide.addText(`Processing Node ${index + 1}`, { x: 0.5, y: 0.5, fontSize: 18, bold: true });
      // Add the node's data (formatted as JSON) to the slide
      const nodeDataStr = JSON.stringify(node.data, null, 2);
      slide.addText(nodeDataStr, { x: 0.5, y: 1.5, fontSize: 12, color: "363636" });
    });

    // Write and download the PPT file
    pptx.writeFile(`${workflowName}.pptx`);
  };

  // Load saved workflow nodes from local storage.
  useEffect(() => {
    const savedWorkflow = localStorage.getItem("workflow");
    if (savedWorkflow) {
      const workflowData = JSON.parse(savedWorkflow);
      const newNodes = workflowData.map((item: any, index: number) => ({
        id: `processingNode-${index}`,
        type: "processingNode",
        position: { x: 300, y: 100 + index * 150 }, // Position to the right of file node
        data: {
          updateNodeData: (id: string, updatedData: any) => {
            setNodes((nds) =>
              nds.map((node) =>
                node.id === id ? { ...node, data: { ...node.data, ...updatedData } } : node
              )
            );
          },
          deleteNode,
          generatedCode: item.script,
          prompt: item.name,
          alreadyGenerated: true,
          hasFileConnection: false
        },
      }));
      setNodes((existingNodes) => [...existingNodes, ...newNodes]);
    }
  }, [setNodes, deleteNode]);

  // Automatically add a file node if processed file data exists.
  useEffect(() => {
    if (processedFile && processedFile.filePath && processedFile.data) {
      // Prevent duplicates by checking if a file node exists with the same filePath.
      const fileNodeExists = nodes.some(
        (node) =>
          node.type === "fileNode" &&
          node.data?.file?.filePath === processedFile.filePath
      );
      
      if (!fileNodeExists) {
        const fileNodeId = nanoid();
        fileNodeRef.current = fileNodeId;
        
        const newFileNode: Node = {
          id: fileNodeId,
          type: "fileNode",
          position: { x: 100, y: 100 },
          data: {
            file: processedFile,
            updateNodeData,
            deleteNode,
          },
        };

        setNodes((prevNodes) => [...prevNodes, newFileNode]);

        // Optionally update the workflow name based on the file's name.
        if (workflowName === "New Workflow" && processedFile.fileName) {
          setWorkflowName(`${processedFile.fileName.split(".")[0]} Workflow`);
        }
      }
    } else if (processedFile) {
      console.warn(
        "Received processedFile but missing required properties:",
        processedFile
      );
    }
  }, [processedFile, nodes, setNodes, workflowName, deleteNode]);

  // If the processed file includes prompts, create processing nodes for each prompt.
  useEffect(() => {
    if (processedFile && processedFile.prompts && Array.isArray(processedFile.prompts)) {
      const promptNodes: Node[] = processedFile.prompts.map((prompt, index) => ({
        id: nanoid(),
        type: "processingNode",
        position: { x: 300, y: 100 + index * 150 },
        data: {
          prompt: prompt.name || prompt.promptText,
          generatedCode: prompt.pandasCode,
          alreadyGenerated: true,
          updateNodeData,
          deleteNode,
          hasFileConnection: false
        },
      }));
      // Add these prompt nodes if they are not already present
      setNodes((existingNodes) => [...existingNodes, ...promptNodes]);
    }
  }, [processedFile, setNodes, deleteNode]);

  // Create connections between file node and processing nodes
  useEffect(() => {
    // Only run if we have at least one file node and one processing node
    const fileNodes = nodes.filter(node => node.type === "fileNode");
    const processingNodes = nodes.filter(node => node.type === "processingNode");
    
    if (fileNodes.length > 0 && processingNodes.length > 0) {
      const fileNodeId = fileNodes[0].id;
      fileNodeRef.current = fileNodeId;
      const fileNodeData = fileNodes[0].data?.file;
      
      const existingConnections = new Set(
        edges.map(edge => `${fileNodeId}-${edge.target}`)
      );
      
      // Create new edges only for processing nodes that aren't connected yet
      const newEdges = processingNodes
        .filter(node => !existingConnections.has(`${fileNodeId}-${node.id}`))
        .map(processingNode => ({
          id: `edge-${fileNodeId}-${processingNode.id}`,
          source: fileNodeId,
          target: processingNode.id,
          animated: true,
        }));
      
      if (newEdges.length > 0) {
        setEdges(currentEdges => [...currentEdges, ...newEdges]);
        
        // Update each processing node with the file data
        processingNodes.forEach(node => {
          if (!node.data.hasFileConnection) {
            updateNodeData(node.id, { 
              file: fileNodeData,
              hasFileConnection: true 
            });
          }
        });
      }
    }
  }, [nodes, edges, setEdges, updateNodeData]);

  // Automatically create edges from every processing node to a reporting node when added.
  useEffect(() => {
    const reportingNodes = nodes.filter(node => node.type === "reportingNode");
    const processingNodes = nodes.filter(node => node.type === "processingNode");
    
    if (reportingNodes.length > 0 && processingNodes.length > 0) {
      reportingNodes.forEach(reportingNode => {
        const newEdges = processingNodes
          .filter(procNode => !edges.some(edge => edge.source === procNode.id && edge.target === reportingNode.id))
          .map(procNode => ({
            id: `edge-${procNode.id}-${reportingNode.id}`,
            source: procNode.id,
            target: reportingNode.id,
            animated: true,
          }));
        if (newEdges.length > 0) {
          setEdges(currentEdges => [...currentEdges, ...newEdges]);
        }
      });
    }
  }, [nodes, edges, setEdges]);

  // After edges are created, make sure to propagate data
  useEffect(() => {
    propagateFileData();
  }, [edges, propagateFileData]);

  // Click outside settings dropdown to close it.
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as HTMLElement)) {
        setShowSettings(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="flex h-screen flex-col">
      <header className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white py-3 px-8">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard")}
              className="text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1
              className="text-xl font-semibold focus:outline-none focus:ring-2 focus:ring-blue-400"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => setWorkflowName(e.target.innerText)}
            >
              {workflowName}
            </h1>
          </div>
          <div ref={settingsRef} className="relative">
            <button
              className="rounded-full bg-white p-1"
              onClick={() => setShowSettings((prev) => !prev)}
            >
              <UserCircle className="h-6 w-6 text-blue-600" />
            </button>
            {showSettings && (
              <div className="absolute -right-2 mt-2 bg-white border rounded shadow-lg py-1 px-3 z-[100]">
                <div className="w-4 h-4 rotate-45 -z-[10] absolute -top-[2px] right-4 bg-white"></div>
                <button
                  onClick={handleUserLogOut}
                  className="text-blue-600 font-semibold text-sm w-max"
                >
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="flex">
        <Sidebar onDragStart={onDragStart} getNodesData={getNodesData} workflowName={workflowName} />
        <div
          className="w-3/4 h-[calc(100vh-64px)]"
          onDrop={onDrop}
          onDragOver={(e) => e.preventDefault()}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={nodeTypes}
            defaultEdgeOptions={defaultEdgeOptions}
            edgesFocusable={true}
            edgesUpdatable={true}
            deleteKeyCode={["Backspace", "Delete"]}
          >
            <Background />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
};

export default DashboardCanvas;
