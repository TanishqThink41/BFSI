import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Info } from "lucide-react";

interface FileViewerProps {
  open: boolean;
  onClose: () => void;
  fileName: string;
  data: any[] | null;
  columns: string[] | null;
  explanation?: string;
  markdownTable?: string;
  filterCondition?: {
    column: string;
    value: string;
    additionalCondition?: {
      column: string;
      operator: ">" | "<" | "==" | ">=" | "<=";
      value: string | number;
    };
  };
}

export function FileViewer({
  open,
  onClose,
  fileName,
  data = [],
  columns = [],
  explanation = "",
  markdownTable = "",
  filterCondition,
}: FileViewerProps) {
  const [activeView, setActiveView] = useState<"table" | "explanation">("table");
  const [sheetMetadata, setSheetMetadata] = useState<Record<string, { originalColumn: string; cleanColumn: string }[]>>({});
  const [cleanColumnMap, setCleanColumnMap] = useState<Record<string, string>>({});
  const [parsedExplanation, setParsedExplanation] = useState<React.ReactNode | null>(null);
  const [tableData, setTableData] = useState<any[] | null>(null);
  const [tableColumns, setTableColumns] = useState<string[] | null>(null);

  useEffect(() => {
    if (markdownTable) {
      const { parsedData, parsedColumns } = parseMarkdownTable(markdownTable);
      if (filterCondition && parsedData.length > 0) {
        const filteredData = parsedData.filter(row => {
          const primaryMatch = row[filterCondition.column] === filterCondition.value;
          if (primaryMatch && filterCondition.additionalCondition) {
            const { column, operator, value } = filterCondition.additionalCondition;
            const cellValue = isNaN(Number(row[column])) ? row[column] : Number(row[column]);
            const compareValue = typeof value === 'string' && !isNaN(Number(value)) ? Number(value) : value;
            switch (operator) {
              case ">": return cellValue > compareValue;
              case "<": return cellValue < compareValue;
              case "==": return cellValue == compareValue;
              case ">=": return cellValue >= compareValue;
              case "<=": return cellValue <= compareValue;
              default: return true;
            }
          }
          return primaryMatch;
        });
        setTableData(filteredData);
      } else {
        setTableData(parsedData);
      }
      setTableColumns(parsedColumns);
    } else {
      setTableData(data);
      setTableColumns(columns);
    }
  }, [markdownTable, data, columns, filterCondition]);

  const parseMarkdownTable = (markdownTable: string) => {
    const cleanTable = markdownTable.trim();
    const lines = cleanTable.split('\n').filter(line => line.trim() !== '');
    const headerLine = lines[0];
    const parsedColumns = headerLine.split('|').map(h => h.trim()).filter(h => h);
    const parsedData = lines.slice(2).map(row => {
      const values = row.split('|').map(cell => cell.trim()).filter((_, i) => i > 0 && i <= parsedColumns.length);
      return parsedColumns.reduce((obj, header, index) => {
        obj[header] = values[index] || '';
        return obj;
      }, {} as Record<string, string>);
    });
    return { parsedData, parsedColumns };
  };

  useEffect(() => {
    if (!tableColumns || tableColumns.length === 0) return;
    const metadata: Record<string, { originalColumn: string; cleanColumn: string }[]> = {};
    const columnMap: Record<string, string> = {};
    tableColumns.forEach(col => {
      const m = col.match(/^(.+?)__(.+)$/);
      if (m) {
        const sheet = m[1], clean = m[2].replace(/^_/, "");
        metadata[sheet] = metadata[sheet] || [];
        metadata[sheet].push({ originalColumn: col, cleanColumn: clean });
        columnMap[col] = clean;
      } else {
        metadata["Other"] = metadata["Other"] || [];
        metadata["Other"].push({ originalColumn: col, cleanColumn: col.replace(/^_/, "") });
        columnMap[col] = col.replace(/^_/, "");
      }
    });
    setSheetMetadata(metadata);
    setCleanColumnMap(columnMap);
  }, [tableColumns]);

  useEffect(() => {
    if (!explanation) {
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

    setParsedExplanation(parseMarkdown(explanation));
  }, [explanation]);

  const groupedData: Record<string, string[]> = {};
  Object.entries(sheetMetadata).forEach(([sheet, cols]) => {
    groupedData[sheet] = cols.map(c => c.originalColumn);
  });

  const hasValidData = Array.isArray(tableData) && tableData.length > 0;
  const hasValidColumns = Array.isArray(tableColumns) && tableColumns.length > 0;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-screen-lg w-full max-h-screen-lg h-[80vh] flex flex-col">
        <DialogHeader className="flex justify-between items-center">
          <DialogTitle className="text-xl font-bold">{fileName}</DialogTitle>
        </DialogHeader>

        <Tabs value={activeView} onValueChange={(value) => setActiveView(value as "table" | "explanation")} className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="grid grid-cols-2 mb-4">
            <TabsTrigger value="table">Table View</TabsTrigger>
            <TabsTrigger value="explanation">Explanation</TabsTrigger>
          </TabsList>

          <TabsContent value="table" className="flex-1 overflow-auto">
            {hasValidData && hasValidColumns ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead className="bg-gray-100 sticky top-0">
                    {Object.keys(groupedData).length > 0 && (
                      <tr>
                        {Object.entries(groupedData).map(([sheet, cols], idx, arr) => (
                          <th key={sheet} colSpan={cols.length} className="py-2 px-3 text-center text-sm font-bold text-blue-700 bg-blue-50 border relative">
                            <div className="flex items-center justify-center gap-1">
                              <Info className="h-4 w-4" />
                              {sheet}
                            </div>
                            {idx > 0 && <div className="absolute left-0 top-0 w-px h-full bg-blue-200" />}
                            {idx < arr.length - 1 && <div className="absolute right-0 top-0 w-px h-full bg-blue-200" />}
                          </th>
                        ))}
                      </tr>
                    )}
                    <tr>
                      {tableColumns?.map(col => (
                        <th key={col} className="py-2 px-3 text-left text-sm font-medium text-gray-700 border">
                          {cleanColumnMap[col] || col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tableData?.map((row, i) => (
                      <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                        {tableColumns?.map(col => (
                          <td key={col} className="py-2 px-3 text-sm text-gray-700 border">
                            {row[col] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-gray-500">No data available</p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="explanation" className="flex-1 overflow-auto p-4">
            {parsedExplanation ? (
              <div className="prose prose-sm max-w-none">
                {parsedExplanation}
              </div>
            ) : (
              <div className="flex items-center justify-center h-full">
                <p className="text-gray-500">No explanation available</p>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="flex justify-end pt-4 border-t border-gray-200">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
