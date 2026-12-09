"use client";
import { useState, useEffect } from "react";
import type { ChangeEvent } from "react";
import { Plus, Trash2, ScanLine } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CardTitle } from "@/components/ui/card";
import {
  InventoryItem,
  CombinedDialogProps,
} from "../../../types/inventory.types";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/utils/notify";
import { useTransactionForm } from "@/hooks/useTransactionForm";
import { getUserFriendlyErrorMessage } from "@/utils/errorHandler";
import * as accountingService from "@/services/accounting.service";
import BillScanner from "./BillScanner";
import { formatCurrency } from "@/utils/formatCurrency";
import { CurrencyUtil } from "@/utils/currency.util";
import { BillData } from "../../../types/ocr.types";
import { fetchInventoryItem } from "@/hooks/fetchInventoryItems";

export default function CombinedAddDialog({
  onTransactionAdded,
  buttonLabel = "Add New",
  variant = "outline",
}: CombinedDialogProps) {
  const [open, setOpen] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [isLoadingInventory, setIsLoadingInventory] = useState(false);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [itemSearchTerms, setItemSearchTerms] = useState<string[]>([""]);
  const [showDropdowns, setShowDropdowns] = useState<boolean[]>([false]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [accountGroups, setAccountGroups] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const { 
    formData, 
    setFormData, 
    loading: isSubmitting, 
    error: submitError, 
    submitTransaction,
    resetForm
  } = useTransactionForm(() => {
    if (onTransactionAdded) onTransactionAdded({} as any); 
    setOpen(false);
  });

  // Fetch inventory and accounts
  useEffect(() => {
    if (open) {
      fetchInventoryItems();
      fetchAccounts();
      fetchAccountGroups();
      fetchCustomers();
    }
  }, [open]);

  const fetchInventoryItems = async () => {
    setIsLoadingInventory(true);
    try {
      const data = await fetchInventoryItem();
      const itemsList = Array.isArray(data) ? data : (data as any)?.inventory || [];
      setInventoryItems(itemsList);
    } catch (err) {
      setInventoryItems([]);
    } finally {
      setIsLoadingInventory(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const data = await accountingService.getAccounts();
      setAccounts(data || []);
    } catch (err) {
        // Intentionally ignore errors.
    }
  };

  const fetchAccountGroups = async () => {
    try {
      const data = await accountingService.getAccountGroups();
      setAccountGroups(data || []);
    } catch (err) {
  // Intentionally ignore errors.
    }
  };

  const fetchCustomers = async () => {
    try {
      const data = await accountingService.getCustomers();
      setCustomers(data || []);
    } catch (err) {
  // Intentionally ignore errors.
    }
  };

  const getCurrentDate = () => {
    return new Date().toLocaleDateString("en-US", { 
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleClientSearchChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { value } = e.target;
    setFormData((prev) => ({ ...prev, clientName: value }));
    setShowClientDropdown(value.trim().length > 0);
  };

  const handleSelectClient = (party: any) => {
    setFormData((prev) => ({
      ...prev,
      clientName: party.name || prev.clientName,
      companyName: party.companyName || party.name || prev.companyName,
      vatNo: party.vatNo || "",
      email: party.email || "",
      phone: party.phone || "",
    }));
    setShowClientDropdown(false);
  };

  const handleItemFieldChange = (e, index: number) => {
    const { name, value } = e.target;
    const newItems = [...formData.items];
    const updatedItem = { ...newItems[index], [name]: value };

    if (name === "quantity" || name === "price") {
      const quantity = CurrencyUtil.parse(updatedItem.quantity);
      const price = CurrencyUtil.parse(updatedItem.price);
      updatedItem.amount = CurrencyUtil.mul(quantity, price).toNumber(); // or keep as string if formData types updated
    }

    newItems[index] = updatedItem;
    setFormData({...formData, items: newItems});
  };

  const handleItemSearchChange = (e, index: number) => {
    const value = e.target.value;
    const newSearchTerms = [...itemSearchTerms];
    newSearchTerms[index] = value;
    setItemSearchTerms(newSearchTerms);

    const newShowDropdowns = [...showDropdowns];
    newShowDropdowns[index] = true;
    setShowDropdowns(newShowDropdowns);

    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], itemName: value };
    setFormData({...formData, items: newItems});
  };

  const handleSelectItem = (inventoryItem: any, index: number) => {
    const rawPrice = inventoryItem.price?.$numberDecimal ?? inventoryItem.price ?? inventoryItem.sellingPrice ?? 0;
    const priceNum = Number(rawPrice) || 0;
    const qtyNum = Number(formData.items[index]?.quantity) || 1;
    const newItems = [...formData.items];
    newItems[index] = {
      ...newItems[index],
      itemName: inventoryItem.name,
      productCategory: inventoryItem.tags?.[0] || inventoryItem.category || "",
      unit: inventoryItem.baseUnit || "PCS",
      price: priceNum,
      amount: priceNum * qtyNum
    };
    setFormData({...formData, items: newItems});

    const newSearchTerms = [...itemSearchTerms];
    newSearchTerms[index] = inventoryItem.name;
    setItemSearchTerms(newSearchTerms);

    const newShowDropdowns = [...showDropdowns];
    newShowDropdowns[index] = false;
    setShowDropdowns(newShowDropdowns);
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [{ itemName: "", quantity: 1, price: 0, amount: 0, productCategory: "", unit: "PCS" }, ...formData.items]
    });
    setItemSearchTerms((prev) => ["", ...prev]);
    setShowDropdowns((prev) => [false, ...prev]);
  };

  const removeItem = (index: number) => {
    if (formData.items.length <= 1) return;
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData({...formData, items: newItems});
    setItemSearchTerms((prev) => prev.filter((_, i) => i !== index));
    setShowDropdowns((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (post: boolean, e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!showConfirmation) {
      setIsPosting(post);
      setShowConfirmation(true);
      return;
    }
    try {
      await submitTransaction(isPosting);
      toast.success(isPosting ? "Transaction posted to ledger" : "Draft saved successfully");
      setShowConfirmation(false);
    } catch (err) { 
      const friendlyMessage = getUserFriendlyErrorMessage(err);
      toast.error(friendlyMessage);
    }
    // setOpen(false);
  };

  const handleSubmitConfirmation = async () => {
    await handleSubmit(isPosting);
  };

  const handleReset = () => {
    resetForm();
    setItemSearchTerms([""]);
    setShowDropdowns([false]);
    setShowConfirmation(false);
  };

  const handleOpenChange = (open: boolean) => {
    setOpen(open);
  };

  const totalAmount = formData.items
    .reduce((total, item) => total.plus(CurrencyUtil.parse(item.amount || 0)), CurrencyUtil.parse(0))
    .toNumber();

  const getFilteredItems = (searchTerm: string) => {
    if (!inventoryItems || !inventoryItems.length) return [];
    if (!searchTerm || !searchTerm.trim()) return inventoryItems.slice(0, 10);
    return inventoryItems
      .filter((invItem) => (invItem.name || "").toLowerCase().includes(searchTerm.toLowerCase().trim()))
      .slice(0, 10);
  };

  const handleInputBlur = (index: number) => {
    setTimeout(() => {
      const newShowDropdowns = [...showDropdowns];
      newShowDropdowns[index] = false;
      setShowDropdowns(newShowDropdowns);
    }, 200);
  };

  // â”€â”€â”€ Handle OCR Bill Data â”€â”€â”€
  const handleBillDataExtracted = (data: BillData) => {
    // Auto-fill form fields from extracted bill data
    const extractedItems = data.items.length > 0
      ? data.items.map(item => ({
          itemName: item.itemName || "",
          quantity: item.quantity || 1,
          price: item.price || 0,
          amount: item.amount || (item.quantity * item.price) || 0,
          productCategory: item.productCategory || "",
          unit: item.unit || "PCS",
        }))
      : [];

    setFormData(prev => {
      // Filter out any completely empty default items so we don't leave blanks
      const existingItems = prev.items.filter(item => 
        item.itemName.trim() !== "" || item.price > 0 || item.quantity > 1
      );
      
      const newItems = [...existingItems, ...extractedItems];
      
      // If we still have no items, ensure at least one blank row exists
      if (newItems.length === 0) {
        newItems.push({ itemName: "", quantity: 1, price: 0, amount: 0, productCategory: "", unit: "PCS" });
      }

      // Sync the search dropdown states to match the new items array length
      setItemSearchTerms(newItems.map(item => item.itemName));
      setShowDropdowns(newItems.map(() => false));

      return {
        ...prev,
        clientName: data.clientName || prev.clientName,
        vatNo: data.vatNo || prev.vatNo,
        vatBillNo: data.vatBillNo || prev.vatBillNo,
        category: data.category || prev.category,
        items: newItems,
      };
    });
  };

  const cashBankAccounts = accounts.filter(
    (a: any) => a.accountGroup?.name?.toLowerCase().includes("cash") || 
                a.accountGroup?.name?.toLowerCase().includes("bank") ||
                a.name?.toLowerCase().includes("cash") ||
                a.name?.toLowerCase().includes("bank")
  );

  const clientSearchTerm = (formData.clientName || "").toLowerCase().trim();

  const filteredParties = accounts.filter(acc => {
    if (!clientSearchTerm) return false;
    const isSales = formData.category?.toLowerCase() === "sales";
    const groupName = (typeof acc.accountGroup === "object" ? acc.accountGroup?.name : "")?.toLowerCase() || "";
    const accName = (acc.name || "").toLowerCase();
    
    const nameMatch = accName.includes(clientSearchTerm);
    
    const isMatchingGroup = isSales 
      ? (groupName.includes("debtor") || groupName.includes("receivable"))
      : (groupName.includes("creditor") || groupName.includes("payable"));
      
    return isMatchingGroup && nameMatch;
  }).slice(0, 5);

  const filteredCustomers = customers.filter(c => {
    if (!clientSearchTerm) return false;
    const searchable = [
      c.name,
      c.companyName,
      c.vatNo,
      c.email,
      c.phone,
    ].filter(Boolean).join(" ").toLowerCase();

    return searchable.includes(clientSearchTerm);
  }).slice(0, 8);

  // Combine unique parties from both sources
  const allParties = [
    ...filteredCustomers.map(c => ({
      name: c.name,
      companyName: c.companyName,
      vatNo: c.vatNo,
      email: c.email || "",
      phone: c.phone || "",
      type: "Customer",
    })),
    ...filteredParties.filter(p => !filteredCustomers.some(c => c.name === p.name))
                      .map(p => ({
                        name: p.name,
                        companyName: p.name,
                        vatNo: p.vatNo || "",
                        email: "",
                        phone: "",
                        type: "Account",
                      }))
  ].slice(0, 8);

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>
          {variant === "outline" ? (
            <Button variant="outline" className="w-full flex items-center justify-center gap-2 py-3">
              <Plus size={20} />
              <CardTitle className="text-lg font-semibold">{buttonLabel}</CardTitle>
            </Button>
          ) : (
            <Button variant="default">{buttonLabel}</Button>
          )}
        </DialogTrigger>
        <DialogContent className="sm:max-w-[680px] p-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-200/80 bg-white px-6 py-4 pr-12">
            <DialogHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <DialogTitle className="text-base font-semibold text-slate-900">
                    Add New Transaction
                  </DialogTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Record a sales or expense voucher, or scan a PDF/image bill
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setScannerOpen(true)}
                  className="h-8 rounded-lg border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                >
                  <ScanLine className="mr-1.5 h-3.5 w-3.5 text-slate-500" />
                  Scan PDF / Image
                </Button>
              </div>
            </DialogHeader>
          </div>

          <BillScanner
            open={scannerOpen}
            onOpenChange={setScannerOpen}
            onDataExtracted={handleBillDataExtracted}
          />

          <form onSubmit={(e) => { e.preventDefault(); handleSubmit(false); }}>
            <div className="max-h-[calc(90vh-145px)] overflow-y-auto px-6 py-5 space-y-5">
              {submitError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {submitError}
                </div>
              )}

              {/* Section 1: Party & Billing */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 space-y-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Party & Payment Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5 relative">
                    <Label htmlFor="clientName" className="text-xs font-medium text-slate-700">
                      Client / Party Name *
                    </Label>
                    <Input
                      id="clientName"
                      name="clientName"
                      value={formData.clientName}
                      onChange={handleClientSearchChange}
                      onFocus={() => setShowClientDropdown(formData.clientName.trim().length > 0)}
                      onBlur={() => setTimeout(() => setShowClientDropdown(false), 200)}
                      placeholder="Search or enter party"
                      disabled={isSubmitting}
                      autoComplete="off"
                      className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                    />
                    {showClientDropdown && allParties.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-52 overflow-auto">
                        {allParties.map((party, idx) => (
                          <div
                            key={`${party.type}-${party.name}-${idx}`}
                            className="px-3 py-2 hover:bg-slate-50 cursor-pointer flex flex-col border-b border-slate-100 last:border-0"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectClient(party);
                            }}
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-xs font-semibold text-slate-800">{party.name}</span>
                              <Badge variant="outline" className="text-[9px] h-4 uppercase">
                                {party.type}
                              </Badge>
                            </div>
                            {party.companyName && party.companyName !== party.name && (
                              <span className="text-[11px] text-slate-500">{party.companyName}</span>
                            )}
                            {(party.vatNo || party.email) && (
                              <span className="text-[10px] text-slate-400">
                                {[party.vatNo ? `PAN: ${party.vatNo}` : "", party.email || ""].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="vatNo" className="text-xs font-medium text-slate-700">
                      VAT / PAN No.
                    </Label>
                    <Input
                      id="vatNo"
                      name="vatNo"
                      value={formData.vatNo}
                      onChange={handleChange}
                      placeholder="Optional 9-digit PAN"
                      disabled={isSubmitting}
                      className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-medium text-slate-700">
                      Email Address
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="client@example.com"
                      disabled={isSubmitting}
                      className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="vatBillNo" className="text-xs font-medium text-slate-700">
                      Bill / Reference #
                    </Label>
                    <Input
                      id="vatBillNo"
                      name="vatBillNo"
                      value={formData.vatBillNo}
                      onChange={handleChange}
                      placeholder="Optional bill number"
                      disabled={isSubmitting}
                      className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="category" className="text-xs font-medium text-slate-700">
                      Transaction Type
                    </Label>
                    <select
                      id="category"
                      name="category"
                      value={formData.category}
                      onChange={handleChange}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-slate-400"
                      disabled={isSubmitting}
                    >
                      <option value="">Select Category</option>
                      <option value="Sales">Sales</option>
                      <option value="Expenses">Expenses</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="paymentStatus" className="text-xs font-medium text-slate-700">
                      Payment Status
                    </Label>
                    <select
                      id="paymentStatus"
                      name="paymentStatus"
                      value={formData.paymentStatus}
                      onChange={handleChange}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-slate-400"
                      disabled={isSubmitting}
                    >
                      <option value="paid">Full Payment</option>
                      <option value="partial">Partial Payment</option>
                      <option value="due">Due / Unpaid</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="taxRate" className="text-xs font-medium text-slate-700">
                      VAT Rate (%)
                    </Label>
                    <Input
                      id="taxRate"
                      name="taxRate"
                      type="number"
                      value={formData.taxRate}
                      onChange={handleChange}
                      placeholder="13"
                      disabled={isSubmitting}
                      className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-5">
                    <input
                      id="taxIncluded"
                      name="taxIncluded"
                      type="checkbox"
                      checked={Boolean(formData.taxIncluded)}
                      onChange={(e) => setFormData({ ...formData, taxIncluded: e.target.checked })}
                      className="rounded border-slate-300 w-4 h-4 text-emerald-600"
                      disabled={isSubmitting}
                    />
                    <Label htmlFor="taxIncluded" className="text-xs font-medium text-slate-700 cursor-pointer">
                      Prices include VAT
                    </Label>
                  </div>
                </div>

                {formData.paymentStatus !== "paid" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="partyAccountGroupId" className="text-xs font-medium text-slate-700">
                      Ledger Group for Party
                    </Label>
                    <select
                      id="partyAccountGroupId"
                      value={formData.partyAccountGroupId || ""}
                      onChange={(e) => setFormData({ ...formData, partyAccountGroupId: e.target.value })}
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-slate-400"
                      disabled={isSubmitting}
                    >
                      <option value="">
                        Default ({formData.category === "Sales" ? "Sundry Debtors" : "Sundry Creditors"})
                      </option>
                      {accountGroups
                        .filter((g) => (formData.category === "Sales" ? g.nature === "ASSET" : g.nature === "LIABILITY"))
                        .map((g) => (
                          <option key={g._id} value={g._id}>
                            {g.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {formData.paymentStatus === "partial" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="amountPaid" className="text-xs font-medium text-slate-700">
                        Amount Paid
                      </Label>
                      <Input
                        id="amountPaid"
                        type="number"
                        value={formData.amountPaid}
                        onChange={(e) => setFormData({ ...formData, amountPaid: Number(e.target.value) })}
                        placeholder="0.00"
                        disabled={isSubmitting}
                        className="h-9 rounded-lg border-slate-200 bg-white text-sm"
                      />
                    </div>
                  )}

                  {formData.paymentStatus !== "due" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="paymentAccount" className="text-xs font-medium text-slate-700">
                        Payment Account (Cash/Bank)
                      </Label>
                      <select
                        id="paymentAccount"
                        value={formData.paymentAccountId}
                        onChange={(e) => setFormData({ ...formData, paymentAccountId: e.target.value })}
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-slate-400"
                        disabled={isSubmitting}
                      >
                        <option value="">Select Account</option>
                        {cashBankAccounts.map((acc) => (
                          <option key={acc._id} value={acc._id}>
                            {acc.name} ({acc.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Line Items ({formData.items.length})
                  </h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addItem}
                    disabled={isSubmitting}
                    className="h-8 rounded-lg border-slate-200 px-2.5 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <Plus size={14} className="mr-1" /> Add Item
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {formData.items.map((item, index) => (
                    <div key={index} className="rounded-xl border border-slate-200 bg-white p-3.5 relative space-y-3 shadow-2xs">
                      {formData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          className="absolute top-3 right-3 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          disabled={isSubmitting}
                          title="Remove item"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                      <div className="grid grid-cols-12 gap-2.5">
                        <div className="col-span-12 sm:col-span-5 relative">
                          <Label className="text-[11px] font-medium text-slate-600 mb-1 block">Item Name</Label>
                          <Input
                            value={itemSearchTerms[index] || ""}
                            onChange={(e) => handleItemSearchChange(e, index)}
                            onFocus={() => {
                              const newShowDropdowns = [...showDropdowns];
                              newShowDropdowns[index] = true;
                              setShowDropdowns(newShowDropdowns);
                            }}
                            onBlur={() => handleInputBlur(index)}
                            placeholder="Search or enter item"
                            disabled={isSubmitting}
                            className="h-9 rounded-lg border-slate-200 text-sm"
                          />
                          {showDropdowns[index] && (
                            <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-40 overflow-auto">
                              {getFilteredItems(itemSearchTerms[index]).map((invItem) => (
                                <div
                                  key={invItem._id}
                                  className="px-3 py-2 hover:bg-slate-50 cursor-pointer text-xs border-b border-slate-100 last:border-0"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleSelectItem(invItem, index)}
                                >
                                  <span className="font-medium text-slate-800">{invItem.name}</span>{" "}
                                  <span className="text-slate-500">({formatCurrency(invItem.price || 0)})</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <Label className="text-[11px] font-medium text-slate-600 mb-1 block">Qty</Label>
                          <Input
                            name="quantity"
                            type="number"
                            value={item.quantity}
                            onChange={(e) => handleItemFieldChange(e, index)}
                            disabled={isSubmitting}
                            className="h-9 rounded-lg border-slate-200 text-sm tabular-nums"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2">
                          <Label className="text-[11px] font-medium text-slate-600 mb-1 block">Unit</Label>
                          {(() => {
                            const inventoryItem = inventoryItems.find((candidate) => candidate.name === item.itemName);
                            const units = inventoryItem
                              ? [inventoryItem.baseUnit || "PCS", ...(inventoryItem.alternateUnits || []).map((unit) => unit.unit)]
                              : [item.unit || "PCS"];
                            return (
                              <select
                                name="unit"
                                value={item.unit || units[0]}
                                onChange={(e) => handleItemFieldChange(e, index)}
                                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
                                disabled={isSubmitting}
                              >
                                {Array.from(new Set(units)).map((unit) => (
                                  <option key={unit} value={unit}>
                                    {unit}
                                  </option>
                                ))}
                              </select>
                            );
                          })()}
                        </div>
                        <div className="col-span-4 sm:col-span-3">
                          <Label className="text-[11px] font-medium text-slate-600 mb-1 block">Rate</Label>
                          <Input
                            name="price"
                            type="number"
                            value={item.price}
                            onChange={(e) => handleItemFieldChange(e, index)}
                            disabled={isSubmitting}
                            className="h-9 rounded-lg border-slate-200 text-sm tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter className="border-t border-slate-200 bg-slate-50/80 px-6 py-3.5">
              <div className="flex flex-wrap items-center justify-between w-full gap-3">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 block">
                    Total Amount
                  </span>
                  <span className="text-base font-bold tabular-nums text-slate-900">
                    {formatCurrency(totalAmount)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => { setOpen(false); handleReset(); }}
                    disabled={isSubmitting}
                    className="h-9 rounded-lg border-slate-200 text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(e) => handleSubmit(false, e)}
                    disabled={isSubmitting}
                    className="h-9 rounded-lg border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    Save Draft
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={(e) => handleSubmit(true, e)}
                    disabled={isSubmitting}
                    className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Post to Ledger
                  </Button>
                </div>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={showConfirmation} onOpenChange={setShowConfirmation}>
         
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Confirm Transaction</DialogTitle>
          
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="bg-gray-50 p-3 rounded-md space-y-1">
              <div className="flex justify-between text-sm"><span className="text-gray-500">Client:</span> <span className="font-semibold">{formData.clientName}</span></div>
              <div className="flex justify-between text-sm"><span className="text-gray-500">Type:</span> <span className="font-semibold">{formData.category}</span></div>
              <div className="flex justify-between text-sm"><span className="text-gray-500">Status:</span> <span className="font-semibold capitalize">{formData.paymentStatus}</span></div>
              <div className="flex justify-between text-sm border-t pt-2 mt-2"><span className="font-bold">Total Amount:</span> <span className="font-bold">{formatCurrency(totalAmount)}</span></div>
              {formData.paymentStatus === "partial" && (
                <div className="flex justify-between text-sm text-green-600"><span className="font-medium">Amount Paying Now:</span> <span className="font-bold">{formatCurrency(formData.amountPaid)}</span></div>
              )}
            </div>
            <p className="text-xs text-gray-500 italic text-center">
              {isPosting ? "This will post a voucher directly to the general ledger." : "This will save a draft voucher that must be approved later."}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowConfirmation(false)} disabled={isSubmitting}>Back</Button>
            <Button onClick={handleSubmitConfirmation} disabled={isSubmitting}>{isSubmitting ? "Processing..." : isPosting ? "Confirm Post" : "Confirm Draft"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

