import { useState, useEffect, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { getAccounts } from "@/services/accounting.service";
import { Account } from "../../../types/accounting.types";
import { Button } from "@/components/ui/button";
import { toast } from "@/utils/notify";
import { createPurchaseOrder, createSupplier, fetchSupplierLedgers, fetchSuppliers } from "@/services/purchase.service";
import { Plus, Trash2 } from "lucide-react";
import ScanDocumentButton from "@/components/common/ScanDocumentButton";
import { BillData } from "../../../types/ocr.types";
import { formatCurrency } from "@/utils/formatCurrency";
import { buildSupplierOptions } from "@/utils/supplierOptions";

type PurchaseOrderRow = {
  _id: string;
  orderNumber?: string;
  supplierName?: string;
  totalAmount?: number | string;
  createdAt?: string;
  pending?: boolean;
};

export default function CreatePurchaseOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const [supplierName, setSupplierName] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [supplierPhone, setSupplierPhone] = useState("");
  const [supplierPAN, setSupplierPAN] = useState("");
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState("");

  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [ledgerAccounts, setLedgerAccounts] = useState<Account[]>([]);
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
      .then((accountsList) => {
        const paymentAccounts = (accountsList || []).filter((account: Account) => {
          const name = account.name?.toLowerCase?.() || "";
          const groupValue = typeof account.accountGroup === "string" ? account.accountGroup : account.accountGroup?.name || "";
          const groupName = groupValue.toLowerCase();
          return (
            account.type === "ASSET" &&
            (groupName.includes("cash") || groupName.includes("bank") || name.includes("cash") || name.includes("bank"))
          );
        });

        setAccounts(paymentAccounts);
        if (paymentAccounts.length > 0 && !paymentAccountId) {
          setPaymentAccountId(paymentAccounts[0]._id);
        }
      })
      .catch(console.error);
  }, [paymentAccountId]);

  const supplierOptions = useMemo(
    () => buildSupplierOptions(suppliers, ledgerAccounts),
    [suppliers, ledgerAccounts]
  );

  const [items, setItems] = useState([{ itemName: "", unit: "pcs", quantity: 0, price: 0, amount: 0 }]);
  const [taxRate, setTaxRate] = useState(15);
  const [taxIncluded, setTaxIncluded] = useState(true);

  const [subtotal, setSubtotal] = useState(0);
  const [tax, setTax] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);

  const resetForm = () => {
    setSupplierName("");
    setSupplierEmail("");
    setSupplierPhone("");
    setSupplierPAN("");
    setExpectedDeliveryDate("");
    setPaymentMethod("CASH");
    setPaymentAccountId("");
    setTransactionId("");
    setItems([{ itemName: "", unit: "pcs", quantity: 0, price: 0, amount: 0 }]);
    setTaxRate(15);
    setTaxIncluded(true);
    setSubtotal(0);
    setTax(0);
    setTotalAmount(0);
  };

  const createMutation = useMutation({
    mutationFn: (payload: any) => createPurchaseOrder(payload),
    onMutate: async (payload: any) => {
      await queryClient.cancelQueries({ queryKey: ["purchase", "orders"] });
      const previous = queryClient.getQueryData<{ data: PurchaseOrderRow[] }>(["purchase", "orders"]);
      const optimisticRow: PurchaseOrderRow = {
        _id: `temp-po-${Date.now()}`,
        orderNumber: `PO-${Date.now()}`,
        supplierName: payload.supplierName,
        totalAmount: payload.totalAmount,
        createdAt: new Date().toISOString(),
        pending: true,
      };
      queryClient.setQueryData<{ data: PurchaseOrderRow[] }>(["purchase", "orders"], (old) => ({
        data: [optimisticRow, ...(old?.data || [])],
      }));
      return { previous };
    },
    onError: (_err, _payload, context) => {
      queryClient.setQueryData<{ data: PurchaseOrderRow[] }>(["purchase", "orders"], context?.previous);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchase", "orders"] });
    },
  });

  useEffect(() => {
    let newSubtotal = 0;
    const updatedItems = items.map((item: any) => {
      const amount = (Number(item.quantity) || 0) * (Number(item.price) || 0);
      newSubtotal += amount;
      return { ...item, amount };
    });

    if (JSON.stringify(updatedItems) !== JSON.stringify(items)) {
      setItems(updatedItems);
    }

    setSubtotal(newSubtotal);
    const newTax = (newSubtotal * (Number(taxRate) || 0)) / 100;
    setTax(newTax);
    setTotalAmount(newSubtotal + newTax);
  }, [items, taxRate]);

  const handleAddItem = () => setItems([...items, { itemName: "", unit: "pcs", quantity: 0, price: 0, amount: 0 }]);
  const handleRemoveItem = (index: number) => { if (items.length > 1) setItems(items.filter((_, i) => i !== index)); };
  const handleItemChange = (index: number, field: string, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0 || !items[0].itemName) {
      toast.error("Please add at least one item.");
      return;
    }

    setLoading(true);
    try {
      const data = { 
        supplierName, 
        supplierEmail, 
        supplierPhone,
        supplierPAN,
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate) : undefined,
        items, 
        taxRate,
        subtotal, 
        tax, 
        totalAmount,
        paymentMethod,
        paymentAccountId,
        transactionId,
      };
      await createMutation.mutateAsync(data);
      toast.success("Purchase Order created successfully!");
      resetForm();
      navigate("/purchase/orders");
    } catch (error) {
      toast.error(error);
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
      setSupplierName(created.companyName || companyName);
      if (created.email) setSupplierEmail(created.email);
      if (created.phone) setSupplierPhone(created.phone);
      if (created.taxNumber) setSupplierPAN(created.taxNumber);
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
    if (data.clientName) {
      const needle = data.clientName.trim().toLowerCase();
      const matched = supplierOptions.find((s: any) => {
        const candidate = String(s.companyName || s.name || s.supplierName || "").trim().toLowerCase();
        return candidate === needle || candidate.includes(needle) || needle.includes(candidate);
      });
      if (matched) {
        setSupplierName(matched.companyName || matched.name || matched.supplierName);
        if (matched.email) setSupplierEmail(matched.email);
        if (matched.phone) setSupplierPhone(matched.phone);
        if (matched.taxNumber || matched.panNumber) setSupplierPAN(matched.taxNumber || matched.panNumber);
        setShowNewSupplierForm(false);
      } else {
        setSupplierName("");
        setNewSupplierData({
          companyName: data.clientName.trim(),
          email: data.email || "",
          phone: data.phone || "",
          taxNumber: data.vatNo || "",
        });
        setShowNewSupplierForm(true);
      }
    }
    if (data.email) setSupplierEmail(data.email);
    if (data.phone) setSupplierPhone(data.phone);
    if (data.vatNo) setSupplierPAN(data.vatNo);
    if (typeof data.taxIncluded === "boolean") setTaxIncluded(data.taxIncluded);
    if (Array.isArray(data.items) && data.items.length > 0) {
      setItems(
        data.items.map((it) => {
          const qty = Number(it.quantity || 1);
          const price = Number(it.price || 0);
          return {
            itemName: it.itemName || "",
            unit: "pcs",
            quantity: qty,
            price,
            amount: Number(it.amount || qty * price),
          };
        })
      );
    }
  };

  return (
    <div className="p-4 sm:p-4 max-w-6xl mx-auto w-full">
      <div className="mb-3 rounded-[32px] via-white to-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Create Purchase Order</h1>
        </div>
        <ScanDocumentButton onDataExtracted={handleOcrExtracted} />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <section className="grid gap-3">
          <div className="bg-white rounded-[28px] border border-slate-200 p-4 shadow-sm">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-emerald-600">Supplier details</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">Vendor information</h2>
              </div>
              <p className="text-sm text-slate-500">Enter supplier contact, delivery, and payment information.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-700">Supplier Name *</label>
                  {/* <button
                    type="button"
                    onClick={() => setShowNewSupplierForm((v) => !v)}
                    className="text-xs font-medium text-emerald-600 hover:text-emerald-700"
                  >
                    {showNewSupplierForm ? "Cancel" : "+ New Supplier"}
                  </button> */}
                </div>
                <select
                  required
                  value={supplierName}
                  onChange={(e) => {
                    const name = e.target.value;
                    setSupplierName(name);
                    const selected = supplierOptions.find((s) => (s.companyName || s.name || s.supplierName) === name);
                    if (selected) {
                      if (selected.email) setSupplierEmail(selected.email);
                      if (selected.phone) setSupplierPhone(selected.phone);
                      if (selected.taxNumber || selected.panNumber) setSupplierPAN(selected.taxNumber || selected.panNumber);
                    }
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
                <label className="text-sm font-medium text-slate-700">Supplier Email <span className="text-slate-400 font-normal">(optional)</span></label>
                <input
                  value={supplierEmail}
                  onChange={e => setSupplierEmail(e.target.value)}
                  type="email"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  placeholder="supplier@example.com"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Supplier Phone <span className="text-slate-400 font-normal">(optional)</span></label>
                <input
                  value={supplierPhone}
                  onChange={e => setSupplierPhone(e.target.value)}
                  type="tel"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  placeholder="e.g. 977-01-1234567"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Supplier PAN / VAT Number <span className="text-slate-400">(optional)</span></label>
                <input value={supplierPAN} onChange={e => setSupplierPAN(e.target.value)} className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100" placeholder="9-digit PAN/VAT, if available" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Expected Delivery Date</label>
                <input
                  type="date"
                  value={expectedDeliveryDate}
                  onChange={e => setExpectedDeliveryDate(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="DIGITAL_WALLET">Digital Wallet</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Pay From Account</label>
                <select
                  value={paymentAccountId}
                  onChange={e => setPaymentAccountId(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="">Select Account</option>
                  {accounts.map(acc => (
                    <option key={acc._id} value={acc._id}>{acc.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Transaction ID</label>
                <input
                  value={transactionId}
                  onChange={e => setTransactionId(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-[28px] border border-slate-200 p-4 shadow-sm">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Purchase items</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">Order line items</h2>
              </div>
              <Button type="button" onClick={handleAddItem} variant="outline" size="sm" className="flex items-center gap-2">
                <Plus size={14} /> Add Item
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 font-medium">
                  <tr>
                    <th className="p-3 w-1/2">Item Name</th>
                    <th className="p-3 w-24">Qty</th>
                    <th className="p-3 w-24">Unit</th>
                    <th className="p-3 w-32">Price</th>
                    <th className="p-3 w-32">Amount</th>
                    <th className="p-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, index) => (
                    <tr key={index}>
                      <td className="p-2">
                        <input
                          required
                          value={item.itemName}
                          onChange={e => handleItemChange(index, "itemName", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100"
                          placeholder="Description"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          required
                          type="number"
                          min="0"
                          value={item.quantity}
                          onChange={e => handleItemChange(index, "quantity", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100"
                        />
                      </td>
                      <td className="p-2">
                        <input value={item.unit || ""} onChange={e => handleItemChange(index, "unit", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100" placeholder="pcs" />
                      </td>
                      <td className="p-2">
                        <input
                          required
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.price}
                          onChange={e => handleItemChange(index, "price", e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-100"
                        />
                      </td>
                      <td className="p-2 font-medium text-slate-700">{formatCurrency(item.amount)}</td>
                      <td className="p-2 text-center">
                        <button type="button" onClick={() => handleRemoveItem(index)} className="text-red-400 hover:text-red-600 p-1">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <div className="w-full max-w-xs space-y-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-medium">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span>Tax Rate (%):</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={taxRate}
                    onChange={e => setTaxRate(Number(e.target.value))}
                    className="w-20 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-right text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax Amount:</span>
                  <span className="font-medium">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between text-lg font-bold text-slate-900 border-t border-slate-200 pt-2">
                  <span>Total:</span>
                  <span>{formatCurrency(totalAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-4">
            <Button type="button" variant="outline" onClick={() => navigate("/purchase/orders")} className="px-4">
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-emerald-500 hover:bg-emerald-600 text-white px-4">
              {loading ? "Creating..." : "Create Purchase Order"}
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
