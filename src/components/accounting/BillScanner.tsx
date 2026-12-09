"use client";
import { useState, useRef, useCallback } from "react";
import {
  Camera,
  Upload,
  X,
  Loader2,
  ScanLine,
  Check,
  RotateCcw,
  FileText,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import toast from "react-hot-toast";
import { extractBillData } from "@/services/ocr.service";
import { BillData } from "../../../types/ocr.types";

interface BillScannerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDataExtracted: (data: BillData) => void;
}

type ScannerStep = "choose" | "camera" | "preview" | "processing" | "result";

export default function BillScanner({ open, onOpenChange, onDataExtracted }: BillScannerProps) {
  const [step, setStep] = useState<ScannerStep>("choose");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [extractedData, setExtractedData] = useState<BillData | null>(null);
  const [error, setError] = useState<string>("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isPdfFile = (file: File | null) =>
    Boolean(file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")));

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    setStep("choose");
    setImageFile(null);
    setImagePreview("");
    setExtractedData(null);
    setError("");
    setIsDragging(false);
    onOpenChange(false);
  }, [stopCamera, onOpenChange]);

  const startCamera = useCallback(async () => {
    try {
      setError("");
      setStep("camera");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);
    } catch (err) {
      console.error("Camera error:", err);
      setError("Camera access was unavailable. Please upload a PDF or image file instead.");
      setStep("choose");
    }
  }, []);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `bill_capture_${Date.now()}.jpg`, { type: "image/jpeg" });
          setImageFile(file);
          setImagePreview(canvas.toDataURL("image/jpeg", 0.9));
          stopCamera();
          setStep("preview");
        }
      },
      "image/jpeg",
      0.9
    );
  }, [stopCamera]);

  const loadSelectedFile = useCallback((file: File | undefined) => {
    if (!file) return;
    const valid = file.type.startsWith("image/") || isPdfFile(file);
    if (!valid) {
      setError("Unsupported file format. Please upload a PDF, JPG, PNG, or WEBP file.");
      return;
    }
    setError("");
    setImageFile(file);

    const reader = new FileReader();
    reader.onload = (ev) => {
      setImagePreview(ev.target?.result as string);
      setStep("preview");
    };
    reader.readAsDataURL(file);
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      loadSelectedFile(e.target.files?.[0]);
      e.target.value = "";
    },
    [loadSelectedFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      loadSelectedFile(e.dataTransfer.files[0]);
    },
    [loadSelectedFile]
  );

  const processImage = useCallback(async () => {
    if (!imageFile) return;
    setStep("processing");
    setError("");

    try {
      const data = await extractBillData(imageFile);
      if (data.success) {
        onDataExtracted(data);
        toast.success("Document details applied to form");
        handleClose();
      } else {
        setError(data.error || "Could not extract structured fields from this document.");
        setStep("preview");
      }
    } catch (err: any) {
      console.error("OCR error:", err);
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to process the document.";
      setError(message);
      setStep("preview");
      toast.error(message);
    }
  }, [imageFile, onDataExtracted, handleClose]);

  const applyData = useCallback(() => {
    if (extractedData) {
      onDataExtracted(extractedData);
      toast.success("Document details applied to form");
      handleClose();
    }
  }, [extractedData, onDataExtracted, handleClose]);

  const handleRetry = useCallback(() => {
    setImageFile(null);
    setImagePreview("");
    setExtractedData(null);
    setError("");
    setStep("choose");
  }, []);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleClose();
        else onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Clean Enterprise Header */}
        <div className="border-b border-slate-200/80 bg-white px-5 py-4">
          <DialogHeader>
            <div className="flex items-center gap-3 pr-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                <ScanLine className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-semibold text-slate-900">
                  Scan Document
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload a PDF or image to populate form fields and line items
                </p>
              </div>
            </div>
          </DialogHeader>
        </div>

        <div className="p-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Choose / Upload */}
          {step === "choose" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`w-full rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
                  isDragging
                    ? "border-emerald-500 bg-emerald-50/40"
                    : "border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50"
                }`}
              >
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-2xs">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  Click to upload or drag and drop
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supports PDF, PNG, JPG, and WEBP up to 20 MB
                </p>
                <div className="mt-3 flex items-center justify-center gap-1.5">
                  {["PDF", "PNG", "JPG"].map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-500"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </button>

              <button
                type="button"
                onClick={startCamera}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Camera className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-800">Use Camera</p>
                    <p className="text-[11px] text-slate-500">Capture a physical bill or receipt</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,.pdf"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
          )}

          {/* Step 2: Camera */}
          {step === "camera" && (
            <div className="space-y-4">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-4 rounded-lg border border-white/30" />
                <p className="absolute bottom-2.5 left-0 right-0 text-center text-[11px] font-medium text-white/75">
                  Align document within frame
                </p>
              </div>
              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    stopCamera();
                    setStep("choose");
                  }}
                  className="flex-1 rounded-lg border-slate-200 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={capturePhoto}
                  disabled={!isCameraActive}
                  className="flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Camera className="mr-1.5 h-3.5 w-3.5" />
                  Capture Photo
                </Button>
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {/* Step 3: Preview */}
          {step === "preview" && imagePreview && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2">
                  <span className="truncate text-xs font-medium text-slate-700">
                    {imageFile?.name || "Selected document"}
                  </span>
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Remove file"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isPdfFile(imageFile) ? (
                  <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs">
                      <FileText className="h-6 w-6 text-rose-600" />
                    </div>
                    <p className="max-w-full truncate text-sm font-semibold text-slate-800">
                      {imageFile?.name || "Document.pdf"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      PDF Document · {((imageFile?.size || 0) / 1024).toFixed(1)} KB
                    </p>
                  </div>
                ) : (
                  <div className="p-3">
                    <img
                      src={imagePreview}
                      alt="Document preview"
                      className="mx-auto max-h-[300px] rounded-lg object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRetry}
                  className="flex-1 rounded-lg border-slate-200 text-xs"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Replace File
                </Button>
                <Button
                  type="button"
                  onClick={processImage}
                  className="flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ScanLine className="mr-1.5 h-3.5 w-3.5" />
                  Extract Details
                </Button>
              </div>
            </div>
          )}

          {/* Step 4: Processing */}
          {step === "processing" && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
              </div>
              <p className="text-sm font-semibold text-slate-900">Extracting document details</p>
              <p className="mt-1 text-xs text-slate-500">
                Reading party metadata, line items, and totals...
              </p>
            </div>
          )}

          {/* Step 5: Structured Result */}
          {step === "result" && extractedData && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 text-xs font-medium text-emerald-800">
                <span className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Extraction complete
                </span>
                <span className="text-[11px] text-emerald-700">Review before applying</span>
              </div>

              <div className="max-h-[320px] space-y-3 overflow-y-auto pr-0.5">
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <ResultField label="Party / Client" value={extractedData.clientName || ""} />
                  <ResultField label="PAN / VAT No" value={extractedData.vatNo || ""} />
                  <ResultField label="Reference / Bill No" value={extractedData.vatBillNo || ""} />
                  <ResultField label="Category" value={extractedData.category || ""} />
                </div>

                {Array.isArray(extractedData.items) && extractedData.items.length > 0 && (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-3 py-2">Item</th>
                          <th className="px-3 py-2 text-right">Qty × Rate</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {extractedData.items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {item.itemName || "—"}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                              {Number(item.quantity || 0)} × {Number(item.price || 0).toFixed(2)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                              {Number(item.amount || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Extracted Total
                  </span>
                  <span className="text-base font-bold tabular-nums text-slate-900">
                    {Number(extractedData.totalAmount || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRetry}
                  className="flex-1 rounded-lg border-slate-200 text-xs"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Scan Another
                </Button>
                <Button
                  type="button"
                  onClick={applyData}
                  className="flex-1 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Apply to Form
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ResultField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-xs font-semibold text-slate-800">{value || "—"}</p>
    </div>
  );
}
