export interface BillItem {
  itemName: string;
  quantity: number;
  price: number;
  amount: number;
  productCategory?: string;
}

export interface BillData {
  success: boolean;
  clientName?: string | null;
  email?: string | null;
  phone?: string | null;
  vatNo?: string | null;
  vatBillNo?: string | null;
  date?: string | null;
  category?: string | null;
  taxRate?: number;
  taxIncluded?: boolean;
  paymentMethod?: string | null;
  narration?: string | null;
  items: BillItem[];
  totalAmount: number;
  rawText?: string;
  source?: "llm" | "regex";
  imageUrl?: string;
  fileType?: "pdf" | "image";
  error?: string;
}
