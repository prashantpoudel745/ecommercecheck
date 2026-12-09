import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "@/utils/notify";
import { createCreditNote } from "@/services/sales.service";
import ScanDocumentButton from "@/components/common/ScanDocumentButton";
import { BillData } from "../../../types/ocr.types";

export default function CreateCreditNotePage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<any>({});

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      await createCreditNote(formData);
      toast.success("Credit Note created successfully!");
      navigate("/sales/credit-notes");
    } catch (error: any) {
      toast.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleOcrExtracted = (data: BillData) => {
    setFormData((prev: any) => ({
      ...prev,
      customerName: data.clientName || prev.customerName || "",
      invoiceRef: data.vatBillNo || prev.invoiceRef || "",
      amount: data.totalAmount ? Number(data.totalAmount) : prev.amount || "",
      reason: data.narration || prev.reason || "",
    }));
  };

  return (
    <div className="p-4 sm:p-4 max-w-5xl mx-auto w-full">
      <div className="mb-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50 via-white to-slate-50 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl lg:text-2xl font-bold text-slate-900">Create New Credit Note</h1>
          <p className="text-slate-500 mt-1">Fill out the details below to issue a credit note.</p>
        </div>
        <ScanDocumentButton onDataExtracted={handleOcrExtracted} />
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-7">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Customer Name</label>
              <input name="customerName" value={formData.customerName || ""} required onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Invoice Reference (Optional)</label>
              <input name="invoiceRef" value={formData.invoiceRef || ""} onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" placeholder="e.g. INV-12345" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Credit Amount</label>
              <input name="amount" type="number" value={formData.amount ?? ""} required onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
            </div>
            <div className="space-y-2 col-span-2">
              <label className="text-sm font-medium text-slate-700">Reason</label>
              <input name="reason" value={formData.reason || ""} onChange={handleInputChange} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
            </div>
          </div>
          
          <div className="flex items-center gap-4 pt-4 border-t border-slate-100">
            <Button 
              type="submit" 
              disabled={loading} 
              className="bg-emerald-500 hover:bg-emerald-600 text-white min-w-[120px]"
            >
              {loading ? "Saving..." : "Save Record"}
            </Button>
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => navigate("/sales/credit-notes")}
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
