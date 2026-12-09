import { useState } from "react";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import BillScanner from "@/components/accounting/BillScanner";
import { BillData } from "../../../types/ocr.types";

interface ScanDocumentButtonProps {
  onDataExtracted: (data: BillData) => void;
  label?: string;
  className?: string;
}

export default function ScanDocumentButton({
  onDataExtracted,
  label = "Scan PDF / Image",
  className = "",
}: ScanDocumentButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className={`h-9 rounded-lg border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 ${className}`}
        title="Upload a PDF or image to auto-fill form fields"
      >
        <ScanLine className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
        <span>{label}</span>
      </Button>

      <BillScanner
        open={open}
        onOpenChange={setOpen}
        onDataExtracted={onDataExtracted}
      />
    </>
  );
}
