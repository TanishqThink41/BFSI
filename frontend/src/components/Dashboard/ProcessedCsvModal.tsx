import React, { FC, useState, useEffect } from "react";

interface Prompt {
  id?: number;
  name?: string;
  promptText?: string;
  pandasCode?: string;
  explanation?: string;
  data?: any;
}

interface ProcessedCsvModalProps {
  onClose: () => void;
  selectedAgent: Prompt | null;
}

const ProcessedCsvModal: FC<ProcessedCsvModalProps> = ({
  onClose,
  selectedAgent,
}) => {
  const [activeTab, setActiveTab] = useState<"table" | "explanation">("table");
    const [parsedExplanation, setParsedExplanation] = useState<React.ReactNode | null>(null);
  if (!selectedAgent) return null;

  useEffect(() => {
      if (!selectedAgent.explanation) {
        setParsedExplanation(null);
        return;
      }
  
      const parseMarkdown = (md: string) => {
        const lines = md.split(/\r?\n/).filter(line => line.trim() !== "");
        let elements: JSX.Element[] = [];
        let listItems: JSX.Element[] = [];
        let tableBuffer: string[] = [];
        let inList = false;
        let inTable = false;
  
        const renderTable = (tableLines: string[]) => {
          const [headerLine, , ...dataLines] = tableLines;
          const headers = headerLine.split("|").map(h => h.trim()).filter(Boolean);
          const rows = dataLines.map(line =>
            line.split("|").map(cell => cell.trim()).filter(Boolean)
          );
          return (
            <table className="my-4 w-full border border-gray-300">
              <thead className="bg-gray-100">
                <tr>{headers.map((h, i) => <th key={i} className="border px-3 py-2 text-left text-sm font-semibold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                    {row.map((cell, j) => <td key={j} className="border px-3 py-2 text-sm">{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        };
  
        lines.forEach((line, index) => {
          if (/^\|.*\|$/.test(line)) {
            inTable = true;
            tableBuffer.push(line);
            return;
          }
          if (inTable && !/^\|.*\|$/.test(line)) {
            elements.push(renderTable(tableBuffer));
            tableBuffer = [];
            inTable = false;
          }
          if (line.trim().startsWith("- ")) {
            inList = true;
            listItems.push(<li key={`item-${index}`} className="ml-4">{processInlineFormatting(line.replace(/^-\s+/, ''))}</li>);
            return;
          }
          if (inList && !line.trim().startsWith("- ")) {
            elements.push(<ul key={`list-${index}`} className="list-disc pl-5 my-2">{listItems}</ul>);
            listItems = [];
            inList = false;
          }
          if (line.startsWith("##")) {
            elements.push(<h2 key={`heading-${index}`} className="text-xl font-bold mt-4 mb-2">{line.replace(/^##\s+/, '')}</h2>);
            return;
          }
          elements.push(<p key={`p-${index}`} className="my-2">{processInlineFormatting(line)}</p>);
        });
        if (listItems.length > 0) {
          elements.push(<ul key="final-list" className="list-disc pl-5 my-2">{listItems}</ul>);
        }
        if (tableBuffer.length > 0) {
          elements.push(renderTable(tableBuffer));
        }
        return elements;
      };
  
      const processInlineFormatting = (text: string) => {
        const parts = text.split(/(\*\*.*?\*\*)/g);
        return parts.map((part, idx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            const content = part.slice(2, -2);
            if (content.startsWith("*") && content.endsWith("*")) {
              return <strong key={idx}><em>{content.slice(1, -1)}</em></strong>;
            }
            return <strong key={idx}>{content}</strong>;
          }
          const italicParts = part.split(/(\*.*?\*)/g);
          if (italicParts.length > 1) {
            return italicParts.map((iPart, iIdx) => {
              if (iPart.startsWith("*") && iPart.endsWith("*") && iPart.length > 2) {
                return <em key={`${idx}-${iIdx}`}>{iPart.slice(1, -1)}</em>;
              }
              return iPart;
            });
          }
          return part;
        });
      };
  
      setParsedExplanation(parseMarkdown(selectedAgent.explanation));
    }, [selectedAgent.explanation]);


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
            className={`px-4 py-2 border-b-2 ${
              activeTab === "table"
                ? "border-blue-500 text-blue-500"
                : "text-gray-600"
            }`}
          >
            Table View
          </button>
          <button
            onClick={() => setActiveTab("explanation")}
            className={`px-4 py-2 border-b-2 ${
              activeTab === "explanation"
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
            {parsedExplanation ? (
              <div className="prose prose-sm max-w-none">
                {parsedExplanation}
              </div>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-gray-500">No explanation available</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ProcessedCsvModal