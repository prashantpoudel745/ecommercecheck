import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { toast } from "@/utils/notify";
import { createPurchaseBill, createSupplier, fetchPurchaseProforma, fetchSupplierLedgers, fetchSuppliers } from "@/services/purchase.service";
import { getAccounts } from "@/services/accounting.service";
import { Plus, Trash2 } from "lucide-react";
import ScanDocumentButton from "@/components/common/ScanDocumentButton";
import { BillData } from "../../../types/ocr.types";
import { formatCurrency } from "@/utils/formatCurrency";
import { buildSupplierOptions } from "@/utils/supplierOptions";

type PurchaseBillRow = {
  _id: string;
  billNumber?: string;
  supplierName?: string;
  totalAmount?: number | string;
  createdAt?: string;
  pending?: boolean;
};

export default function CreatePurchaseBillPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const proformaId = searchParams.get("proforma");
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState<any>({
    supplierName: "",
    supplierBillNumber: "",
    supplierPAN: "",
    supplierPhone: "",
    dueDate: "",
    paymentStatus: "due",
    amountPaid: 0,
    paymentMethod: "BANK_TRANSFER",
    paymentAccountId: "",
    transactionId: "",
    taxRate: 13,
    taxIncluded: true,
    items: [{ itemName: "", unit: "pcs", quantity: 1, price: 0, amount: 0, vatExempt: false }],
  });

  const [accounts, setAccounts] = useState<any[]>([]);
  const [ledgerAccounts, setLedgerAccounts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [showNewSupplierForm, setShowNewSupplierForm] = useState(false);
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [newSupplierData, setNewSupplierData] = useState({
    companyName: "",
    email: "",
    phone: "",
    taxNumber: "",
  });

  useEffect(() => {
    fetchSuppliers()
      .then((res) => {
        const list = res?.data || res || [];
        setSuppliers(Array.isArray(list) ? list : []);
      })
      .catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    fetchSupplierLedgers()
      .then((res) => setLedgerAccounts(Array.isArray(res?.data) ? res.data : []))
      .catch(() => setLedgerAccounts([]));
  }, []);

  useEffect(() => {
    getAccounts()
      .then((data) => {
        const accountsList = Array.isArray(data) ? data : data?.accounts ?? [];
        setAccounts(accountsList);
      })
      .catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    if (!proformaId) return;
    fetchPurchaseProforma(proformaId)
      .then((response) => {
        const proforma = response.data;
        setFormData((current: any) => ({
          ...current,
          supplierName: proforma.supplierName || "",
          supplierPAN: proforma.supplierPAN || "",
          supplierPhone: proforma.supplierPhone || "",
          taxRate: Number(proforma.taxRate || 0) * (Number(proforma.taxRate || 0) <= 1 ? 100 : 1),
          taxIncluded: Boolean(proforma.taxIncluded),
          items: (proforma.items || []).map((item: any) => ({ ...item, unit: item.unit || "pcs" })),
          sourcePurchaseProformaId: proforma._id,
        }));
      })
      .catch(() => toast.error("Could not load the Purchase Proforma Invoice."));
  }, [proformaId]);

  const cashBankAccounts = useMemo(
    () =>
      accounts.filter((account) => {
        const groupName = account.accountGroup?.name?.toLowerCase?.() || "";
        const accountName = account.name?.toLowerCase?.() || "";
        return (
          account.type === "ASSET" &&
          (groupName.includes("cash") || groupName.includes("bank") || accountName.includes("cash") || accountName.includes("bank"))
        );
      }),
    [accounts]
  );

  const supplierOptions = useMemo(
    () => buildSupplierOptions(suppliers, ledgerAccounts),
    [suppliers, ledgerAccounts]
  );

  const handleInputChange = (e: any) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setFormData({ ...formData, [e.target.name]: value });
  };

  const addItem = () => setFormData({ ...formData, items: [...formData.items, { itemName: "", unit: "pcs", quantity: 1, price: 0, amount: 0, vatExempt: false }] });
  const removeItem = (index: number) => setFormData({ ...formData, items: formData.items.filter((_: any, i: number) => i !== index) });
  const handleItemChange = (index: number, field: string, value: any) => {
    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setFormData({ ...formData, items: newItems });
  };

  const [computed, setComputed] = useState({ taxable: 0, exempt: 0, subtotal: 0, tax: 0, total: 0 });

  useEffect(() => {
    let taxable = 0;
    let exempt = 0;
    const updated = formData.items.map((it: any) => {
      const qty = Number(it.quantity) || 0;
      const price = Number(it.price) || 0;
      const amount = qty * price;
      if (it.vatExempt) exempt += amount; else taxable += amount;
      return { ...it, amount };
    });
    if (JSON.stringify(updated) !== JSON.stringify(formData.items)) {
      setFormData({ ...formData, items: updated });
    }

    const rate = Number(formData.taxRate) || 0;
    let tax = 0;
    let subtotal = 0;
    let total = 0;

    if (formData.taxIncluded && rate > 0) {
      const taxableWithoutVat = taxable / (1 + rate / 100);
      tax = taxable - taxableWithoutVat;
      subtotal = taxableWithoutVat + exempt;
      total = taxable + exempt;
    } else {
      tax = (taxable * rate) / 100;
      subtotal = taxable + exempt;
      total = subtotal + tax;
    }

    setComputed({ taxable, exempt, subtotal, tax, total });
  }, [formData.items, formData.taxRate, formData.taxIncluded]);

  const createMutation = useMutation({
    mutationFn: (payload: any) => createPurchaseBill(payload),
    onMutate: async (payload: any) => {
      await queryClient.cancelQueries({ queryKey: ["purchase", "bills"] });
      const previous = queryClient.getQueryData<{ data: PurchaseBillRow[] }>(["purchase", "bills"]);
      const optimistic: PurchaseBillRow = {
        _id: `temp-bill-${Date.now()}`,
        billNumber: payload.supplierBillNumber || `BILL-${Date.now()}`,
        supplierName: payload.supplierName,
        totalAmount: payload.totalAmount,
        createdAt: new Date().toISOString(),
        pending: true,
      };
      queryClient.setQueryData<{ data: PurchaseBillRow[] }>(["purchase", "bills"], (old) => ({ data: [optimistic, ...(old?.data || [])] }));
      return { previous };
    },
    onError: (_err, _payload, context) => {
      queryClient.setQueryData<{ data: PurchaseBillRow[] }>(["purchase", "bills"], context?.previous);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchase", "bills"] });
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.supplierName) { toast.error("Supplier name required"); return; }
    if (computed.total <= 0) { toast.error("Purchase Invoice total must be greater than zero."); return; }
    setLoading(true);
    try {
      const payload = {
        ...formData,
        taxableAmount: computed.taxable,
        exemptAmount: computed.exempt,
        subtotal: computed.subtotal,
        tax: computed.tax,
        totalAmount: computed.total,
      };
      await createMutation.mutateAsync(payload);
      toast.success("Purchase Invoice saved!");
      navigate("/purchase/bills");
    } catch (err: any) {
      toast.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateInlineSupplier = async () => {
    const companyName = newSupplierData.companyName.trim();
    if (!companyName) {
      toast.error("Supplier name is required");
      return;
    }
    setCreatingSupplier(true);
    try {
      const res = await createSupplier({
        companyName,
        email: newSupplierData.email.trim() || undefined,
        phone: newSupplierData.phone.trim() || undefined,
        taxNumber: newSupplierData.taxNumber.trim() || undefined,
      });
      const created = res?.data || res?.supplier || {
        _id: `sup-${Date.now()}`,
        companyName,
        email: newSupplierData.email.trim(),
        phone: newSupplierData.phone.trim(),
        taxNumber: newSupplierData.taxNumber.trim(),
      };
      setSuppliers((prev) => [created, ...prev]);
      setFormData((prev: any) => ({
        ...prev,
        supplierName: created.companyName || companyName,
        supplierPAN: created.taxNumber || prev.supplierPAN || "",
        supplierPhone: created.phone || prev.supplierPhone || "",
      }));
      setShowNewSupplierForm(false);
      setNewSupplierData({ companyName: "", email: "", phone: "", taxNumber: "" });
      toast.success(`Supplier "${companyName}" created and selected`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to create supplier");
    } finally {
      setCreatingSupplier(false);
    }
  };

  const handleOcrExtracted = (data: BillData) => {
    let matchedSupplier: any = null;
    if (data.clientName) {
      const needle = data.clientName.trim().toLowerCase();
      matchedSupplier = supplierOptions.find((s: any) => {
        const candidate = String(s.companyName || s.name || s.supplierName || "").trim().toLowerCase();
        return candidate === needle || candidate.includes(needle) || needle.includes(candidate);
      });
      if (!matchedSupplier) {
        setNewSupplierData({
          companyName: data.clientName.trim(),
          email: data.email || "",
          phone: data.phone || "",
          taxNumber: data.vatNo || "",
        });
        setShowNewSupplierForm(true);
      } else {
        setShowNewSupplierForm(false);
      }
    }

    setFormData((current: any) => {
      const resolvedSupplier = matchedSupplier
        ? matchedSupplier.companyName || matchedSupplier.name || matchedSupplier.supplierName
        : data.clientName
        ? ""
        : current.supplierName;
      return {
        ...current,
        supplierName: resolvedSupplier,
      supplierBillNumber: data.vatBillNo || current.supplierBillNumber,
      supplierPAN: matchedSupplier?.taxNumber || matchedSupplier?.panNumber || data.vatNo || current.supplierPAN,
      supplierPhone: matchedSupplier?.phone || data.phone || current.supplierPhone,
      taxRate: data.taxRate !== undefined ? Number(data.taxRate) : current.taxRate,
      taxIncluded: typeof data.taxIncluded === "boolean" ? data.taxIncluded : current.taxIncluded,
      items:
        Array.isArray(data.items) && data.items.length > 0
          ? data.items.map((it) => {
              const qty = Number(it.quantity || 1);
              const price = Number(it.price || 0);
              return {
                itemName: it.itemName || "",
                unit: "pcs",
                quantity: qty,
                price,
                amount: Number(it.amount || qty * price),
                vatExempt: false,
              };
            })
          : current.items,
      };
    });
  };

  return (
    <div className="p-4 sm:p-4 max-w-6xl mx-auto w-full">
      <div className="mb-3 rounded-[32px] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Record Purchase Invoice</h1>
        </div>
        <ScanDocumentButton onDataExtracted={handleOcrExtracted} />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <section className="grid gap-3">
          <div className="bg-white rounded-[28px] border border-slate-200 p-4 shadow-sm">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-emerald-600">Purchase invoice details</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">Supplier billing info</h2>
              </div>
              <p className="text-sm text-slate-500">Record the supplier bill number, due date, and payment details.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-700">Supplier Name *</label>
                  <button
                    type="button"
                    onClick={() => setShowNewSupplierForm((v) => !v)}
                    className="text-xs font-medium text-emerald-600 hover:text-emerald-700"
                  >
                    {showNewSupplierForm ? "Cancel" : "+ New Supplier"}
                  </button>
                </div>
                <select
                  name="supplierName"
                  required
                  value={formData.supplierName}
                  onChange={(e) => {
                    const name = e.target.value;
                    const selected = supplierOptions.find((s) => (s.companyName || s.name || s.supplierName) === name);
                    setFormData((prev: any) => ({
                      ...prev,
                      supplierName: name,
                      supplierPAN: selected?.taxNumber || selected?.panNumber || prev.supplierPAN || "",
                      supplierPhone: selected?.phone || prev.supplierPhone || "",
                    }));
                  }}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="">Select Supplier / Ledger...</option>
                  {supplierOptions.map((s: any) => {
                    const name = s.companyName || s.name || s.supplierName;
                    return (
                      <option key={s._id} value={name}>
                        {s.displayName || `${name}${s.accountGroup ? ` (${s.accountGroup})` : ""}`}
                      </option>
                    );
                  })}
                </select>
                {showNewSupplierForm && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                    <p className="text-xs font-semibold text-emerald-900">
                      Create New Supplier
                    </p>
                    <input
                      type="text"
                      value={newSupplierData.companyName}
                      onChange={(e) => setNewSupplierData((p) => ({ ...p, companyName: e.target.value }))}
                      placeholder="Supplier / Company Name *"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="email"
                        value={newSupplierData.email}
                        onChange={(e) => setNewSupplierData((p) => ({ ...p, email: e.target.value }))}
                        placeholder="Email (optional)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={newSupplierData.taxNumber}
                        onChange={(e) => setNewSupplierData((p) => ({ ...p, taxNumber: e.target.value }))}
                        placeholder="9-digit PAN (optional)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={creatingSupplier}
                      onClick={handleCreateInlineSupplier}
                      className="h-8 w-full rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      {creatingSupplier ? "Creating..." : "Save & Select Supplier"}
                    </Button>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Supplier VAT Bill Number</label>
                <input name="supplierBillNumber" required value={formData.supplierBillNumber} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="e.g. INV-2023-01" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Supplier PAN / VAT Number <span className="text-slate-400">(optional)</span></label>
                <input name="supplierPAN" value={formData.supplierPAN} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="Enter supplier PAN or VAT" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Supplier Phone <span className="text-slate-400 font-normal">(optional)</span></label>
                <input name="supplierPhone" value={formData.supplierPhone} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="e.g. 977-01-1234567" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Due Date</label>
                <input name="dueDate" type="date" required value={formData.dueDate} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Payment Status</label>
                <select name="paymentStatus" value={formData.paymentStatus} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100">
                  <option value="due">Due / Unpaid</option>
                  <option value="partial">Partial</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
              {formData.paymentStatus === "partial" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-slate-700">Amount Paid</label>
                  <input name="amountPaid" type="number" min="0" step="0.01" value={formData.amountPaid} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="0.00" />
                </div>
              )}
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Payment Account</label>
                <select name="paymentAccountId" value={formData.paymentAccountId || ""} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100">
                  <option value="">Select cash/bank account</option>
                  {cashBankAccounts.map((account) => (
                    <option key={account._id} value={account._id}>{account.name} {account.code ? `(${account.code})` : ""}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Payment Method</label>
                <select name="paymentMethod" value={formData.paymentMethod} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100">
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CREDIT_CARD">Credit/Debit Card</option>
                  <option value="DIGITAL_WALLET">Digital Wallet</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Transaction ID</label>
                <input name="transactionId" value={formData.transactionId} onChange={handleInputChange} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="Optional" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[28px] border border-slate-200 p-4 shadow-sm">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Purchase items</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">Line items</h2>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addItem} className="flex items-center gap-2">
                <Plus size={14} /> Add Item
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="p-3">Item Name</th>
                    <th className="w-24 p-3">Qty</th>
                    <th className="w-24 p-3">Unit</th>
                    <th className="w-32 p-3">Cost</th>
                    <th className="w-32 p-3">Amount</th>
                    <th className="w-24 p-3 text-center">VAT</th>
                    <th className="w-12 p-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {formData.items.map((item: any, index: number) => (
                    <tr key={index}>
                      <td className="p-2">
                        <input required value={item.itemName} onChange={(e) => handleItemChange(index, "itemName", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" placeholder="Item name" />
                      </td>
                      <td className="p-2">
                        <input value={item.unit || ""} onChange={(e) => handleItemChange(index, "unit", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" placeholder="pcs" />
                      </td>
                      <td className="p-2">
                        <input required type="number" min="1" value={item.quantity} onChange={(e) => handleItemChange(index, "quantity", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
                      </td>
                      <td className="p-2">
                        <input required type="number" min="0" step="0.01" value={item.price} onChange={(e) => handleItemChange(index, "price", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" />
                      </td>
                      <td className="p-2 font-medium text-slate-700">{formatCurrency(item.amount)}</td>
                      <td className="p-2 text-center">
                        <input type="checkbox" checked={!item.vatExempt} onChange={(e) => handleItemChange(index, "vatExempt", !e.target.checked)} className="h-4 w-4 rounded border-gray-300 text-emerald-600" title="VAT applicable" />
                      </td>
                      <td className="p-2 text-center">
                        <button type="button" onClick={() => removeItem(index)} className="p-1 text-red-400 hover:text-red-600"><Trash2 size={16} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <div className="w-full max-w-xs space-y-3 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Tax Rate (%):</span>
                  <input type="number" min="0" max="100" value={formData.taxRate} onChange={(e) => setFormData({ ...formData, taxRate: Number(e.target.value) })} className="w-20 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-right text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" />
                </div>
                <div className="flex items-center gap-2 text-slate-600">
                  <input id="taxIncluded" name="taxIncluded" type="checkbox" checked={Boolean(formData.taxIncluded)} onChange={(e) => setFormData({ ...formData, taxIncluded: e.target.checked })} className="rounded border-gray-300 w-4 h-4 text-emerald-600" />
                  <label htmlFor="taxIncluded" className="text-sm font-medium text-slate-700 mb-0">Prices include VAT</label>
                </div>
                <div className="flex justify-between text-slate-600"><span>Taxable:</span><span>{formatCurrency(computed.taxable)}</span></div>
                <div className="flex justify-between text-slate-600"><span>Non-taxable:</span><span>{formatCurrency(computed.exempt)}</span></div>
                <div className="flex justify-between text-slate-600"><span>Subtotal:</span><span>{formatCurrency(computed.subtotal)}</span></div>
                <div className="flex justify-between text-slate-600"><span>Tax:</span><span>{formatCurrency(computed.tax)}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-bold text-slate-900"><span>Total:</span><span>{formatCurrency(computed.total)}</span></div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 pt-4 border-t border-slate-100">
            <Button type="submit" disabled={loading} className="bg-emerald-500 hover:bg-emerald-600 text-white min-w-[120px] rounded-2xl">{loading ? "Saving..." : "Save Record"}</Button>
            <Button type="button" variant="outline" onClick={() => navigate("/purchase/bills")}>Cancel</Button>
          </div>
        </section>
      </form>
    </div>
  );
}
