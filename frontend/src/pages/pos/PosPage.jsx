import ItemStockStrip from "@/components/ItemStockStrip";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import ReturnModal from "@/components/ReturnModal";
import { printInvoiceById } from "@/utils/printInvoice";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Search, Plus, Minus, Trash2, ShoppingCart, PauseCircle, Lock, Unlock, CreditCard, Users, CalendarClock, RotateCcw, UserPlus, X, FileText, Boxes, Factory, Ticket, PieChart, Tag, History, Paperclip, Truck, Repeat, ShieldCheck } from "lucide-react";
import api, { printFile } from "@/api/client";
import { useCompanyStore } from "@/store/companyStore";
import { useAuthStore } from "@/store/authStore";
import PageHeader from "@/components/PageHeader";
import ConfirmDialog from "@/components/ConfirmDialog";
import useFinancialDefaults from "@/hooks/useFinancialDefaults";
import InventorySearchModal from "./Modals/InventorySearchModal";
import HeldSalesModal from "./Modals/HeldSalesModal";
import DeliveryModal from "./Modals/DeliveryModal";
import ManufactureOrderModal from "./Modals/ManufactureOrderModal";
import CouponsModal from "./Modals/CouponsModal";
import PaymentModal from "./Modals/PaymentModal";
import CloseShiftModal from "./Modals/CloseShiftModal";
import NewClientModal from "./Modals/NewClientModal";
import HistoryModal from "./Modals/HistoryModal";
import RefundModal from "./Modals/RefundModal";
import InvoiceSuccessModal from "./Modals/InvoiceSuccessModal";

const money = (n) => Number(n || 0).toFixed(3);

// Icon on top in a colored rounded chip, label below. Each rail action gets
// its own accent color so the rail reads at a glance instead of being a wall
// of identical navy icons.
const RAIL_COLORS = {
	sky: "bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-400",
	violet:
		"bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400",
	rose: "bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400",
	amber: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
	emerald:
		"bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400",
	indigo:
		"bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400",
	fuchsia:
		"bg-fuchsia-50 text-fuchsia-600 dark:bg-fuchsia-950 dark:text-fuchsia-400",
	orange:
		"bg-orange-50 text-orange-600 dark:bg-orange-950 dark:text-orange-400",
	cyan: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950 dark:text-cyan-400",
	slate: "bg-slate-100 text-slate-600 dark:bg-navy-800 dark:text-slate-300",
};

function RailButton({ icon: Icon, label, onClick, badge, shortcut, active }) {
	return (
		<button
			onClick={onClick}
			aria-label={label}
			className={`relative group w-11 h-11 rounded-xl flex items-center justify-center text-white transition-colors ${active ? "bg-white/25" : "hover:bg-white/15"}`}>
			<Icon size={22} strokeWidth={1.8} />
			<span className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-full ms-2 z-50 whitespace-nowrap rounded-md bg-navy-900 text-white text-[11px] font-semibold px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg flex items-center gap-2">
				{label}
				{shortcut && <kbd className="font-sans text-[10px] text-slate-300 bg-white/10 rounded px-1">{shortcut}</kbd>}
			</span>
			{!!badge && (
				<span className="absolute top-0 end-0 bg-red-500 text-white text-[10px] leading-none rounded-full min-w-[16px] min-h-[16px] flex items-center justify-center px-1">
					{badge}
				</span>
			)}
		</button>
	);
}

export default function PosPage() {
	const { t, i18n } = useTranslation();
	const navigate = useNavigate();
	const isAr = !!i18n.language?.startsWith("ar");
	// POS-only sign-in (pos.<domain>): branch (and optionally sales person) are fixed by the login.
	const posUser = useAuthStore((s) => s.user);
	const lockBranch = posUser?.pos_only ? posUser.pos_branch_id : null;
	const lockSalesperson = posUser?.pos_only ? posUser.pos_salesperson_id : null;
	const activeCompany = useCompanyStore((s) => s.activeCompany);
	const financialDefaults = useFinancialDefaults();

	const [access, setAccess] = useState(null); // { level, posPermissions, shift }
	const [loadingAccess, setLoadingAccess] = useState(true);
	const [branches, setBranches] = useState([]);
	const [clients, setClients] = useState([]);
	const [clientDue, setClientDue] = useState({});
	const loadClientDue = () => api.get("/pos/client-balances").then((r) => setClientDue(r.data || {})).catch(() => {});
	const [manufacturers, setManufacturers] = useState([]);
	const [salesPeople, setSalesPeople] = useState([]);
	const [activeItemId, setActiveItemId] = useState(null);
	const [salespersonId, setSalespersonId] = useState(() => (useAuthStore.getState().user?.pos_only && useAuthStore.getState().user?.pos_salesperson_id) || localStorage.getItem("pos.salesperson") || "");
	useEffect(() => { api.get("/sales-people").then((r) => setSalesPeople(r.data)).catch(() => {}); }, []);
	useEffect(() => { localStorage.setItem("pos.salesperson", salespersonId || ""); }, [salespersonId]);
	const [manufactureOrderOpen, setManufactureOrderOpen] = useState(false);
	const [isManufactureOrder, setIsManufactureOrderRaw] = useState(false);
	const [mfgCategories, setMfgCategories] = useState([]);
	const [mfgItems, setMfgItems] = useState([]);
	const [mfgCat, setMfgCat] = useState("");
	const [mfgSearch, setMfgSearch] = useState("");
	const setIsManufactureOrder = (v) => {
		setIsManufactureOrderRaw(v);
		if (!v) {
			setCart((prev) => {
				if (prev.some((l) => l.item.is_manufacture)) toast(t("pos.mfgLinesRemoved", { defaultValue: "Manufacture items removed from the cart." }));
				return prev.filter((l) => !l.item.is_manufacture);
			});
		}
	};
	const [manufacturerId, setManufacturerId] = useState("");
	// Manufacture-order photos/files: new ones picked from the computer (uploaded after the
	// sale is saved) + ones already stored on a resumed held sale.
	const [attachFiles, setAttachFiles] = useState([]);
	const [savedAttachments, setSavedAttachments] = useState([]);

	const [openFloat, setOpenFloat] = useState("");
	const [openBranch, setOpenBranch] = useState(() => useAuthStore.getState().user?.pos_only ? (useAuthStore.getState().user.pos_branch_id || "") : "");

	const [query, setQuery] = useState("");
	const [products, setProducts] = useState([]);
	const [cart, setCart] = useState([]); // { item, quantity, unit_price }
	const [clientId, setClientId] = useState("");
	const [clientSearch, setClientSearch] = useState("");
	const [deliveryDate, setDeliveryDate] = useState("");
	const [deliveryAddress, setDeliveryAddress] = useState("");
	// Full sales-invoice header (same fields as the back-office New Sales Invoice).
	const [referenceNo, setReferenceNo] = useState("");
	const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
	const [dueDate, setDueDate] = useState("");
	const [invoiceBranch, setInvoiceBranch] = useState(() => useAuthStore.getState().user?.pos_only ? (useAuthStore.getState().user.pos_branch_id || "") : "");
	useEffect(() => { const br = invoiceBranch || access?.shift?.branch_id; if (!salespersonId || !br || !salesPeople.length) return; const sp = salesPeople.find((x) => x.id === salespersonId); if (sp && sp.branch_id && sp.branch_id !== br) setSalespersonId(""); }, [invoiceBranch, access?.shift?.branch_id, salesPeople]);
	const [invoiceNotes, setInvoiceNotes] = useState("");
	const [newClientOpen, setNewClientOpen] = useState(false);
	const [newClient, setNewClient] = useState({ name_en: "", phone: "" });
	const [savingClient, setSavingClient] = useState(false);
	const [held, setHeld] = useState([]);
	const [payOpen, setPayOpen] = useState(false);
	const [paying, setPaying] = useState(false);
	// Dynamic tender: one amount (+ optional reference) per active Payment
	// Setting Option, keyed by that method's id, plus Credit as its own
	// special case (settles into AR via credit-limit logic, not a GL account).
	const [paymentMethods, setPaymentMethods] = useState([]);
	const [tenderAmounts, setTenderAmounts] = useState({});
	const [tenderRefs, setTenderRefs] = useState({});
	const [creditAmount, setCreditAmount] = useState("");
	const [closeOpen, setCloseOpen] = useState(false);
	const [countedCash, setCountedCash] = useState("");
	const [voidTarget, setVoidTarget] = useState(null);
	const [completedInvoiceId, setCompletedInvoiceId] = useState(null);
	const [nextInvNo, setNextInvNo] = useState("");
	useEffect(() => { api.get("/pos/next-invoice-no").then((r) => setNextInvNo(r.data?.invoice_no || "")).catch(() => {}); }, [completedInvoiceId, access?.shift?.id]);

	const [historyOpen, setHistoryOpen] = useState(false);
	const [historyLoading, setHistoryLoading] = useState(false);
	const [historyRows, setHistoryRows] = useState([]);
	const [historyFilters, setHistoryFilters] = useState({
		date_from: "",
		date_to: "",
		q: "",
	});
	const [refundTarget, setRefundTarget] = useState(null);
	const [refundReason, setRefundReason] = useState("");
	const [refunding, setRefunding] = useState(false);

	// Redesigned rail: main area now shows the invoice line-items table instead
	// of a product grid. Items get added either by typing/scanning a code into
	// the always-visible box below, or via the Inventory icon's search popup.
	const [codeEntry, setCodeEntry] = useState("");
	const [codeSuggestions, setCodeSuggestions] = useState([]);
	const codeInputRef = useRef(null);
	const [inventoryOpen, setInventoryOpen] = useState(false);
	// 'branch' = only this shift's branch stock, 'main' = company-wide across
	// every branch. Defaults to the cashier's own branch since that's what
	// they're actually standing in front of.
	const [inventoryTab, setInventoryTab] = useState("branch");
	const [heldOpen, setHeldOpen] = useState(false);
	const [deliveryOpen, setDeliveryOpen] = useState(false);
	const [couponsOpen, setCouponsOpen] = useState(false);
	const [discountCodes, setDiscountCodes] = useState([]);
	const [discountCode, setDiscountCode] = useState("");
	const [discountPreview, setDiscountPreview] = useState(null);
	const [discountError, setDiscountError] = useState("");
	const [applyingDiscount, setApplyingDiscount] = useState(false);

	const loadAccess = () => {
		setLoadingAccess(true);
		api
			.get("/pos/me")
			.then((r) => setAccess(r.data))
			.finally(() => setLoadingAccess(false));
	};
	const loadHeld = () =>
		api
			.get("/pos/sales/held")
			.then((r) => setHeld(r.data))
			.catch(() => {});

	useEffect(() => {
		if (!activeCompany) return;
		loadAccess();
		api
			.get("/branches")
			.then((r) => setBranches(r.data))
			.catch(() => {});
		api
			.get("/clients")
			.then((r) => setClients(r.data))
			.catch(() => {});
		loadClientDue();
		api
			.get("/manufacturers")
			.then((r) => setManufacturers(r.data))
			.catch(() => {});
		api
			.get("/payment-methods")
			.then((r) => setPaymentMethods(r.data))
			.catch(() => {});
		loadHeld();
	}, [activeCompany]);

	// Central inventory: every sale (any branch) draws from the main store, so POS
	// availability is never scoped to the shift's branch.
	const branchScope = null;

	useEffect(() => {
		if (!access?.shift) return;
		const handle = setTimeout(() => {
			const params = {
				...(query ? { q: query } : {}),
				...(branchScope ? { branch_id: branchScope } : {}),
			};
			api.get("/items", { params }).then((r) => {
				const sorted = [...r.data].sort((a, b) =>
					(a.code || "").localeCompare(b.code || "", undefined, {
						numeric: true,
					}),
				);
				setProducts(sorted.slice(0, 40));
			});
		}, 200);
		return () => clearTimeout(handle);
	}, [query, access?.shift, branchScope]);

	// In a manufacture order the catalog grid is hidden — the operator types the manufacture item code here instead.
	const mfgMatches = (text) => {
		if (!isManufactureOrder) return [];
		const q = String(text || "").trim().toLowerCase();
		if (!q) return [];
		return mfgItems
			.filter((i) => `${i.code} ${i.name_en} ${i.name_ar} ${i.color || ""}`.toLowerCase().includes(q))
			.slice(0, 12)
			.map((i) => ({ ...i, _mfg: true, available_quantity: 999999 }));
	};
	// Live suggestions for the quick code-entry box: matches by code, SKU or
	// name as soon as a couple of characters are typed, so the cashier can pick
	// from a list instead of needing the exact code and pressing Enter blind.
	useEffect(() => {
		if (!access?.shift || !codeEntry.trim()) {
			setCodeSuggestions([]);
			return;
		}
		const handle = setTimeout(() => {
			const params = {
				q: codeEntry.trim(),
				...(branchScope ? { branch_id: branchScope } : {}),
			};
			const { branch_id: _b, ...allParams } = params;
			Promise.all([
				api.get("/items", { params }),
				branchScope ? api.get("/items", { params: allParams }) : Promise.resolve(null),
			])
				.then(([r, all]) => {
					// Out-of-stock / brand-new items are listed too (greyed out) so the
					// cashier can see they exist; only in-stock ones can be added.
					const totals = new Map((all?.data || []).map((x) => [x.id, Number(x.available_quantity)]));
					const rows = r.data.map((x) => ({ ...x, other_stores: Math.max(0, (totals.get(x.id) || 0) - Number(x.available_quantity)) }));
					const sorted = rows.sort((x, y) => Number(Number(y.available_quantity) > 0) - Number(Number(x.available_quantity) > 0)).slice(0, 12);
					setCodeSuggestions([...mfgMatches(codeEntry), ...sorted]);
				})
				.catch(() => setCodeSuggestions(mfgMatches(codeEntry)));
		}, 150);
		return () => clearTimeout(handle);
	}, [codeEntry, access?.shift, branchScope, isManufactureOrder, mfgItems]);

	const total = useMemo(
		() =>
			cart.reduce((s, l) => s + Number(l.quantity) * Number(l.unit_price), 0),
		[cart],
	);
	const hasLineDiscounts = cart.some((l) => l.discount_code || l.discount_preview);
	const lineDiscountTotal = cart.reduce(
		(s, l) => s + Number(l.discount_preview?.discount_amount || 0),
		0,
	);
	const headerDiscountAmount = discountPreview
		? Number(discountPreview.discount_amount || 0)
		: 0;
	const totalDiscount = discountPreview ? headerDiscountAmount : lineDiscountTotal;
	const netTotal = Math.max(total - totalDiscount, 0);
	const canCredit =
		access?.level === "operator" ||
		access?.posPermissions?.includes("credit_sale");
	const canVoid =
		access?.level === "operator" || access?.posPermissions?.includes("void");
	const canRefund =
		access?.level === "operator" || access?.posPermissions?.includes("refund");

	const filteredClients = useMemo(() => {
		if (!clientSearch) return clients;
		const q = clientSearch.toLowerCase();
		return clients.filter(
			(c) =>
				c.name_en?.toLowerCase().includes(q) ||
				c.name_ar?.includes(q) ||
				c.phone?.includes(clientSearch),
		);
	}, [clients, clientSearch]);

	// Enter in the customer search box: pick the top match if there is one,
	// otherwise open the New Customer modal prefilled from what was typed —
	// digits go to Phone, anything else goes to Name (the other field stays
	// required so the cashier still fills it in before saving).
	const handleClientSearchKeyDown = (e) => {
		if (e.key !== "Enter") return;
		e.preventDefault();
		if (filteredClients.length) {
			pickClient(filteredClients[0].id);
			setClientSearch("");
			return;
		}
		const q = clientSearch.trim();
		if (!q) return;
		const isNumeric = /\d/.test(q) && /^[0-9+\-\s]+$/.test(q);
		setNewClient({ name_en: isNumeric ? "" : q, phone: isNumeric ? q : "" });
		setNewClientOpen(true);
	};

	const createQuickClient = async () => {
		if (!newClient.name_en.trim() || !newClient.phone.trim()) {
			toast.error(t("pos.quickClientRequired"));
			return;
		}
		setSavingClient(true);
		try {
			const { data } = await api.post("/clients", {
				name_en: newClient.name_en.trim(),
				name_ar: newClient.name_en.trim(),
				phone: newClient.phone.trim(),
				parent_account_id: financialDefaults.client_parent_account_id || null,
			});
			setClients((prev) => [...prev, data]);
			setClientId(data.id);
			setClientSearch("");
			setNewClient({ name_en: "", phone: "" });
			setNewClientOpen(false);
			toast.success(t("pos.customerAdded"));
		} catch (e) {
			/* toast handled globally */
		} finally {
			setSavingClient(false);
		}
	};

	const loadHistory = (override) => {
		const f = override && typeof override === "object" && "q" in override ? override : historyFilters;
		setHistoryLoading(true);
		const params = {};
		if (f.date_from) params.date_from = f.date_from;
		if (f.date_to) params.date_to = f.date_to;
		if (f.q && f.q.trim()) params.q = f.q.trim();
		api
			.get("/pos/sales/history", { params })
			.then((r) => setHistoryRows(r.data))
			.finally(() => setHistoryLoading(false));
	};
	// Invoice History / Refund open the full-screen invoices page in a new tab (the open sale stays untouched here).
	const openHistory = () => {
		window.open("/pos/invoices", "_blank");
	};
	const todayStr = () => new Date().toISOString().slice(0, 10);
	const printHistoryInvoice = (row) => {
		if (row.date !== todayStr()) {
			toast.error(t("pos.printTodayOnly"));
			return;
		}
		printInvoiceById(row.id);
	};

	const confirmRefund = async () => {
		setRefunding(true);
		try {
			await api.post(`/pos/sales/${refundTarget.id}/refund`, {
				reason: refundReason || undefined,
			});
			toast.success(t("pos.refunded"));
			setRefundTarget(null);
			setRefundReason("");
			loadHistory();
		} catch (e) {
			/* toast handled globally */
		} finally {
			setRefunding(false);
		}
	};

	useEffect(() => {
		if (!isManufactureOrder || mfgCategories.length) return;
		Api_load();
		function Api_load() {
			Promise.all([api.get("/manufacture-catalog/categories"), api.get("/manufacture-catalog/items")])
				.then(([c, i]) => { setMfgCategories(c.data); setMfgItems(i.data); })
				.catch(() => {});
		}
	}, [isManufactureOrder]);
	const mfgShown = mfgItems.filter((i) => (!mfgCat || i.category_id === mfgCat)
		&& (!mfgSearch.trim() || `${i.code} ${i.name_en} ${i.name_ar} ${i.color || ""}`.toLowerCase().includes(mfgSearch.trim().toLowerCase())));
	const addMfgItem = (m) => {
		const id = `mfg:${m.id}`;
		const desc = [m.name_en, m.color, m.size, (m.height || m.length) ? `${m.height ?? ""}x${m.length ?? ""} ${m.dimension_unit}` : ""].filter(Boolean).join(" / ");
		setCart((prev) => {
			if (prev.find((l) => l.item.id === id)) return prev.map((l) => (l.item.id === id ? { ...l, quantity: l.quantity + 1 } : l));
			return [...prev, {
				item: { id, code: m.code, name_en: m.name_en, income_account_id: null, selling_price: m.selling_price, available_quantity: 999999, is_manufacture: true, manufacture_item_id: m.id, prices: m.prices || [] },
				quantity: 1, unit_price: Number((m.prices?.[0]?.selling_price) ?? m.selling_price ?? 0), description: desc,
				manufacturer_id: m.prices?.[0]?.manufacturer_id || m.manufacturer_id || "",
				discount_code: "", discount_preview: null, discount_error: "", is_booked: false, delivery_date: "",
			}];
		});
	};

	const addToCart = (item) => {
		if (Number(item.available_quantity) <= 0)
			return toast.error(t("pos.outOfStock"));
		if (!item.is_manufacture) setActiveItemId(item.id);
		setCart((prev) => {
			const existing = prev.find((l) => l.item.id === item.id);
			if (existing) {
				if (Number(existing.quantity) + 1 > Number(item.available_quantity)) {
					toast.error(t("pos.outOfStock"));
					return prev;
				}
				return prev.map((l) =>
					l.item.id === item.id ? { ...l, quantity: l.quantity + 1 } : l,
				);
			}
			return [
				...prev,
				{
					item,
					quantity: 1,
					unit_price: Number(item.selling_price || 0),
					description: item.name_en,
					discount_code: "",
					discount_preview: null,
					discount_error: "",
					is_booked: true,
					delivery_date: "",
				},
			];
		});
	};
	const changeQty = (itemId, delta) => {
		setCart((prev) =>
			prev
				.map((l) => {
					if (l.item.id !== itemId) return l;
					const next = l.quantity + delta;
					if (next > Number(l.item.available_quantity)) {
						toast.error(t("pos.outOfStock"));
						return l;
					}
					return { ...l, quantity: next };
				})
				.filter((l) => l.quantity > 0),
		);
	};
	const removeLine = (itemId) =>
		setCart((prev) => prev.filter((l) => l.item.id !== itemId));
	const updateCartLine = (itemId, patch) =>
		setCart((prev) => prev.map((l) => (l.item.id === itemId ? { ...l, ...patch } : l)));
	const applyLineDiscount = async (l) => {
		const code = (l.discount_code || "").trim();
		if (!code) return;
		try {
			const { data } = await api.post("/discount-codes/preview", {
				code,
				base_amount: Number(l.quantity) * Number(l.unit_price),
				scope: "line",
				item_id: l.item.is_manufacture ? undefined : l.item.id,
			});
			updateCartLine(l.item.id, { discount_preview: data, discount_error: "" });
		} catch (err) {
			updateCartLine(l.item.id, {
				discount_preview: null,
				discount_error: err.response?.data?.message || t("common.error"),
			});
		}
	};
	const removeLineDiscount = (itemId) =>
		updateCartLine(itemId, { discount_code: "", discount_preview: null, discount_error: "" });
	const clearCart = () => {
		setCart([]);
		setClientId("");
		setDeliveryDate("");
		setDeliveryAddress("");
		setReferenceNo("");
		setInvoiceDate(new Date().toISOString().slice(0, 10));
		setDueDate("");
		setInvoiceBranch(lockBranch || "");
		setInvoiceNotes("");
		setDiscountCode("");
		setDiscountPreview(null);
		setDiscountError("");
		setCodeEntry("");
				setIsManufactureOrder(false);
		setManufacturerId("");
		setAttachFiles([]);
		setSavedAttachments([]);
	};
	const uploadAttachments = async (invoiceId) => {
		if (!isManufactureOrder || !attachFiles.length) return;
		try {
			const fd = new FormData();
			attachFiles.forEach((f) => fd.append("files", f));
			await api.post(`/pos/sales/${invoiceId}/attachments`, fd, {
				headers: { "Content-Type": "multipart/form-data" },
			});
		} catch (e) {
			toast.error(t("pos.attachUploadFailed", { defaultValue: "Sale saved, but the attached files could not be uploaded." }));
		}
	};
	// "Invoice" rail icon — starts a fresh blank sale.
	const newInvoice = () => clearCart();

	// Keyboard shortcuts: F2 = focus "Add item by code"; Alt+N/I/H/R/C/L/M/D/K = action bar; Alt+S = hold; Alt+Enter = pay.
	useEffect(() => {
		const onKey = (e) => {
			if (e.key === "F2") { e.preventDefault(); codeInputRef.current?.focus(); return; }
			if (!e.altKey || e.ctrlKey || e.metaKey) return;
			const map = {
				KeyN: () => newInvoice(),
				KeyI: () => setInventoryOpen(true),
				KeyH: () => openHistory(),
				KeyR: () => canRefund && openHistory(),
				KeyC: () => setCloseOpen(true),
				KeyL: () => setHeldOpen(true),
				KeyM: () => setManufactureOrderOpen(true),
				KeyD: () => setDeliveryOpen(true),
				KeyK: () => { setCouponsOpen(true); loadDiscountCodes(); },
				KeyS: () => navigate("/delivery-schedule"),
				KeyX: () => navigate("/warranty?type=exchange"),
				KeyW: () => navigate("/warranty"),
				KeyS: () => cart.length && hold(),
				Enter: () => cart.length && setPayOpen(true),
			};
			const fn = map[e.code];
			if (fn) { e.preventDefault(); fn(); }
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	});

	// Quick code/barcode entry: typed into the always-visible box above the
	// invoice table, or scanned. Looks for an exact code/sku match first (what
	// a barcode scan produces); falls back to the first search result so a
	// partial code still finds something.
	const addByCode = async () => {
		const code = codeEntry.trim();
		if (!code) return;
		const mfgHit = mfgMatches(code);
		const mfgExact = mfgHit.find((m) => String(m.code).toLowerCase() === code.toLowerCase());
		if (mfgExact || (mfgHit.length === 1)) {
			addMfgItem(mfgExact || mfgHit[0]);
			setCodeEntry(""); setCodeSuggestions([]);
			setTimeout(() => codeInputRef.current?.focus(), 0);
			return;
		}
		try {
			const { data } = await api.get("/items", {
				params: { q: code, ...(branchScope ? { branch_id: branchScope } : {}) },
			});
			if (!data.length) {
				toast.error(t("pos.itemNotFound"));
				return;
			}
			const exact = data.find(
				(p) =>
					p.code?.toLowerCase() === code.toLowerCase() ||
					p.sku?.toLowerCase() === code.toLowerCase() ||
					p.barcode?.toLowerCase() === code.toLowerCase(),
			);
			addToCart(exact || data[0]);
			setCodeEntry("");
			setCodeSuggestions([]);
			// Keep the cursor in the code box so the cashier can immediately type
			// (or scan) the next item — Enter effectively "goes to a new line".
			setTimeout(() => codeInputRef.current?.focus(), 0);
		} catch (e) {
			/* toast handled globally */
		}
	};
	const pickSuggestion = (item) => {
		if (item._mfg) addMfgItem(item); else addToCart(item);
		setCodeEntry("");
		setCodeSuggestions([]);
		setTimeout(() => codeInputRef.current?.focus(), 0);
	};

	const loadDiscountCodes = () =>
		api
			.get("/discount-codes")
			.then((r) => setDiscountCodes(r.data))
			.catch(() => {});
	const applyDiscount = async (codeOverride) => {
		const code = (codeOverride || discountCode).trim().toUpperCase();
		if (!code) return;
		setApplyingDiscount(true);
		try {
			const { data } = await api.post("/discount-codes/preview", {
				code,
				base_amount: total,
				scope: "invoice",
			});
			setDiscountCode(code);
			setDiscountPreview(data);
			setDiscountError("");
			setCouponsOpen(false);
		} catch (err) {
			setDiscountPreview(null);
			setDiscountError(err.response?.data?.message || t("common.error"));
		} finally {
			setApplyingDiscount(false);
		}
	};
	const removeDiscount = () => {
		setDiscountCode("");
		setDiscountPreview(null);
		setDiscountError("");
	};

	// Picking a client prefills the delivery address from their record, but
	// never overwrites an address already typed for this sale.
	const pickClient = (id) => {
		const client = clients.find((c) => c.id === id);
		setClientId(id);
		setDeliveryAddress((prev) =>
			!prev && client?.address ? client.address : prev,
		);
	};

	const openShift = async () => {
		try {
			await api.post("/pos/shift/open", {
				branch_id: openBranch || null,
				opening_float: Number(openFloat || 0),
			});
			toast.success(t("pos.shiftOpened"));
			loadAccess();
		} catch (e) {
			/* toast handled globally */
		}
	};

	const doCloseShift = async () => {
		try {
			await api.post(`/pos/shift/${access.shift.id}/close`, {
				counted_cash: Number(countedCash || 0),
			});
			toast.success(t("pos.shiftClosed"));
			setCloseOpen(false);
			setCountedCash("");
			loadAccess();
		} catch (e) {
			/* toast handled globally */
		}
	};

	const buildLines = () =>
		cart.map((l) => l.item.is_manufacture ? ({
			manufacture_item_id: l.item.manufacture_item_id,
			manufacturer_id: l.manufacturer_id || undefined,
			mfg_details: isManufactureOrder ? l.mfg_details : undefined,
			description: l.description || l.item.name_en,
			quantity: l.quantity,
			unit_price: l.unit_price,
			discount_code: l.discount_code?.trim() || undefined,
		}) : ({
			account_id: l.item.income_account_id,
			item_id: l.item.id,
			is_gift: l.is_gift ? true : undefined,
			gift_value: l.is_gift ? Number(l.gift_orig_price || l.item.selling_price || 0) : undefined,
			mfg_details: isManufactureOrder ? l.mfg_details : undefined,
			description: l.description || l.item.name_en,
			quantity: l.quantity,
			unit_price: l.unit_price,
			discount_code: l.discount_code?.trim() || undefined,
			is_booked: !!(l.is_booked && deliveryDate),
			delivery_date: l.is_booked && deliveryDate ? deliveryDate : undefined,
		}));
	const headerFields = () => ({
		reference_no: referenceNo || undefined,
		date: invoiceDate || undefined,
		due_date: dueDate || undefined,
		branch_id: invoiceBranch || undefined,
		salesperson_id: salespersonId || undefined,
		notes: invoiceNotes || undefined,
	});
	const bookedLineMissingDate = () => false;

	const hold = async () => {
		if (!cart.length) return;
		try {
			if (bookedLineMissingDate())
				return toast.error(t("invoices.bookedNeedsDate"));
			const { data: heldData } = await api.post("/pos/sales", {
				...headerFields(),
				attachments: isManufactureOrder ? savedAttachments : undefined,
				client_id: clientId || null,
				action: "hold",
				lines: buildLines(),
				delivery_date: deliveryDate || null,
				delivery_address: deliveryAddress || null,
				discount_code: discountCode || undefined,
				is_manufacture_order: isManufactureOrder,
				manufacturer_id: isManufactureOrder ? manufacturerId || null : null,
			});
						await uploadAttachments(heldData.id);
			toast.success(t("pos.saleHeld"));
			clearCart();
			loadHeld();
		} catch (e) {
			/* toast handled globally */
		}
	};

	const resumeHeld = (sale) => {
		setCart(
			sale.lines.map((l) => ({
				item: l.manufacture_item_id ? {
					id: `mfg:${l.manufacture_item_id}`,
					name_en: l.description,
					income_account_id: null,
					selling_price: l.unit_price,
					available_quantity: 999999,
					is_manufacture: true,
					manufacture_item_id: l.manufacture_item_id,
				} : {
					id: l.item_id,
					name_en: l.description,
					income_account_id: l.account_id,
					selling_price: l.unit_price,
					available_quantity: 999999,
				},
				quantity: Number(l.quantity),
				unit_price: Number(l.unit_price),
				description: l.description || "",
				mfg_details: l.mfg_details || null,
				mfg_open: !!l.mfg_details,
				discount_code: "",
				discount_preview: null,
				discount_error: "",
				is_booked: !!l.is_booked,
				delivery_date: l.delivery_date || "",
			})),
		);
		setClientId(sale.client_id || "");
		setDeliveryDate(sale.delivery_date || "");
		setDeliveryAddress(sale.delivery_address || "");
		setReferenceNo(sale.reference_no || "");
		setInvoiceDate(sale.date || new Date().toISOString().slice(0, 10));
		setDueDate(sale.due_date || "");
		setInvoiceBranch(sale.branch_id || "");
		if (sale.salesperson_id) setSalespersonId(sale.salesperson_id);
				setInvoiceNotes(sale.notes || "");
		setIsManufactureOrder(!!sale.is_manufacture_order);
		setManufacturerId(sale.manufacturer_id || "");
		setSavedAttachments(Array.isArray(sale.attachments) ? sale.attachments : []);
		setAttachFiles([]);
		voidHeldSilently(sale.id);
	};
	const voidHeldSilently = async (id) => {
		try {
			await api.post(`/pos/sales/${id}/void`);
			loadHeld();
		} catch (e) {}
	};

	const payBranch = invoiceBranch || access?.shift?.branch_id || null;
	const activePaymentMethods = paymentMethods.filter((pm) => pm.is_active && (!pm.branch_id || !payBranch || pm.branch_id === payBranch));
	// Whatever is not paid now stays on the client's account (AR) automatically.
	const paidNow = Object.values(tenderAmounts).reduce((s, v) => s + Number(v || 0), 0);
	const creditAuto = Math.max(0, Math.round((netTotal - paidNow) * 1000) / 1000);
	const tenderTotal = paidNow + (clientId ? creditAuto : 0);
	const resetTender = () => {
		setTenderAmounts({});
		setTenderRefs({});
		setCreditAmount("");
	};
	const submitPayment = async () => {
		if (paidNow > netTotal + 0.001) return toast.error(t("pos.tenderMismatch"));
		if (creditAuto > 0.001 && !clientId)
			return toast.error(t("pos.creditNeedsClient"));
		setPaying(true);
		try {
			const payments = [];
			activePaymentMethods.forEach((pm) => {
				const amt = Number(tenderAmounts[pm.id] || 0);
				if (amt > 0)
					payments.push({
						method: pm.name_en,
						amount: amt,
						account_id: pm.account_id,
						payment_method_id: pm.id,
						reference: (tenderRefs[pm.id] || "").trim() || undefined,
					});
			});
			if (creditAuto > 0.001)
				payments.push({ method: "credit", amount: creditAuto });
			if (bookedLineMissingDate()) {
				setPaying(false);
				return toast.error(t("invoices.bookedNeedsDate"));
			}
			// A delivery date on the order without any booked line means stock is issued NOW.
			// Offer to reserve the items for that date instead (stock stays held until delivered).
			let saleLines = buildLines();
			if (false && deliveryDate && !isManufactureOrder && !cart.some((l) => l.is_booked) && cart.some((l) => !l.item.is_manufacture && !l.is_gift)) {
				const bookThem = window.confirm(
					t("pos.bookForDeliveryAsk", {
						defaultValue: `This order has a delivery date (${deliveryDate}) but no item is booked, so stock will be taken out now.\n\nPress OK to BOOK the items for that date (stock stays reserved until you deliver).\nPress Cancel to sell now and take the stock out immediately.`,
					}),
				);
				if (bookThem) saleLines = saleLines.map((ln) => (ln.item_id && !ln.is_gift ? { ...ln, is_booked: true, delivery_date: deliveryDate } : ln));
			}
			const { data } = await api.post("/pos/sales", {
				...headerFields(),
				attachments: isManufactureOrder ? savedAttachments : undefined,
				client_id: clientId || null,
				action: "complete",
				lines: saleLines,
				payments,
				delivery_date: deliveryDate || null,
				delivery_address: deliveryAddress || null,
				discount_code: discountCode || undefined,
				is_manufacture_order: isManufactureOrder,
				manufacturer_id: isManufactureOrder ? manufacturerId || null : null,
			});
						await uploadAttachments(data.id);
			toast.success(t("pos.saleCompleted"));
			setPayOpen(false);
			resetTender();
			clearCart();
			setCompletedInvoiceId(data.id);
				loadClientDue();
		} catch (e) {
			/* toast handled globally */
		} finally {
			setPaying(false);
		}
	};

	const confirmVoid = async () => {
		try {
			await api.post(`/pos/sales/${voidTarget.id}/void`);
			toast.success(t("pos.saleVoided"));
			loadHeld();
		} catch (e) {
			/* toast handled globally */
		}
		setVoidTarget(null);
	};

	if (loadingAccess)
		return (
			<div className="p-8 text-center text-slate-400">
				{t("common.loading")}
			</div>
		);
	if (!access?.level) {
		return (
			<div>
				<PageHeader title={t("nav.pos")} />
				<div className="card p-8 text-center text-slate-500">
					{t("pos.noAccess")}
				</div>
			</div>
		);
	}

	if (!access.shift) {
		return (
			<div className="max-w-md mx-auto mt-10">
				<div className="card p-8 text-center">
					<div className="w-14 h-14 rounded-2xl bg-navy-900 text-white dark:bg-white dark:text-navy-900 flex items-center justify-center mx-auto mb-4">
						<Unlock size={24} />
					</div>
					<h2 className="font-bold text-lg text-navy-900 dark:text-white mb-1">
						{t("pos.openShiftTitle")}
					</h2>
					<p className="text-sm text-slate-500 mb-6">
						{t("pos.openShiftHint")}
					</p>
					<div className="space-y-3 text-start">
						<div>
							<label className="label">{t("common.branch")}</label>
							<select
								className="input"
								value={openBranch}
								disabled={!!lockBranch}
								onChange={(e) => setOpenBranch(e.target.value)}>
								<option value="">{t("common.select")}</option>
								{branches.map((b) => (
									<option key={b.id} value={b.id}>
										{b.name_en}
									</option>
								))}
							</select>
						</div>
						<div>
							<label className="label">{t("pos.openingFloat")}</label>
							<input
								type="number"
								step="0.001"
								className="input"
								value={openFloat}
								onChange={(e) => setOpenFloat(e.target.value)}
								placeholder="0.000"
							/>
						</div>
					</div>
					<button onClick={openShift} className="btn-primary w-full mt-6">
						{t("pos.openShift")}
					</button>
				</div>
			</div>
		);
	}

	return (
		<div className="dense pos-bold">
			<PageHeader
				title={t("nav.pos")}
				subtitle={t("pos.shiftInfo", {
					branch:
						branches.find((b) => b.id === access.shift.branch_id)?.name_en ||
						t("branches.unbranchedPool"),
					float: money(access.shift.opening_float),
				})}
			/>

				{/* Action bar (above the invoice) */}
				<div className="flex items-start gap-3">
				<div className="flex flex-col items-center gap-1 rounded-2xl bg-black py-2 px-1.5 shrink-0 sticky top-16 z-40 shadow-lg">
					<RailButton
						icon={FileText}
						label={t("pos.railInvoice")}
						shortcut="Alt+N"
						onClick={newInvoice}
					/>
					<RailButton
						icon={Boxes}
						label={t("pos.railInventory")}
						shortcut="Alt+I"
						onClick={() => setInventoryOpen(true)}
					/>
					<RailButton
						icon={History}
						label={t("pos.invoiceHistory")}
						shortcut="Alt+H"
						onClick={openHistory}
					/>
					{canRefund && (
						<RailButton
							icon={RotateCcw}
							label={t("pos.refund")}
						shortcut="Alt+R"
							onClick={openHistory}
						/>
					)}
					<RailButton
						icon={Lock}
						label={t("pos.closeShift")}
						shortcut="Alt+C"
						onClick={() => setCloseOpen(true)}
					/>
					<RailButton
						icon={PauseCircle}
						label={t("pos.railHoldInvoices")}
						shortcut="Alt+L"
						onClick={() => setHeldOpen(true)}
						badge={held.length || null}
					/>
					<RailButton
						icon={Factory}
						label={t("pos.railManufactureOrder")}
						shortcut="Alt+M"
						onClick={() => setManufactureOrderOpen(true)}
						badge={isManufactureOrder ? "✓" : null}
						active={isManufactureOrder}
					/>
					<RailButton
						icon={CalendarClock}
						label={t("invoices.deliveryDate")}
						shortcut="Alt+D"
						onClick={() => setDeliveryOpen(true)}
					/>
					<RailButton
						icon={Ticket}
						label={t("pos.railCoupons")}
						shortcut="Alt+K"
						onClick={() => {
							setCouponsOpen(true);
							loadDiscountCodes();
						}}
					/>
					<RailButton
						icon={Truck}
						label={t("pos.deliverySchedule", { defaultValue: isAr ? "جدول التسليم" : "Delivery schedule" })}
						shortcut="Alt+S"
						onClick={() => navigate("/delivery-schedule")}
					/>
					<RailButton
						icon={Repeat}
						label={t("pos.exchange", { defaultValue: isAr ? "استبدال" : "Exchange" })}
						shortcut="Alt+X"
						onClick={() => navigate("/warranty?type=exchange")}
					/>
					<RailButton
						icon={ShieldCheck}
						label={t("pos.warranty", { defaultValue: isAr ? "الضمان" : "Warranty" })}
						shortcut="Alt+W"
						onClick={() => navigate("/warranty")}
					/>
									</div>
			<div className="grid grid-cols-1 gap-3 flex-1 min-w-0">
				{/* Invoice */}
				<div className="space-y-3 min-w-0">
					{/* Header strip: client, quick code entry, coupon, total, hold/pay */}
					<div className="card p-4 sm:p-5">
						<div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-5 mb-4">
<div className="col-span-2 lg:col-span-4 xl:col-span-6 rounded-xl border border-sky-200 dark:border-sky-900/40 bg-sky-50/70 dark:bg-sky-950/20 p-3 grid grid-cols-2 lg:grid-cols-5 gap-3">
								{nextInvNo && (
									<div className="col-span-2 lg:col-span-5 flex items-center gap-2">
										<span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{t("pos.invoiceNo", { defaultValue: isAr ? "رقم الفاتورة" : "Invoice No." })}</span>
										<span className="px-3 py-1 rounded-lg bg-navy-900 text-white font-bold tabular-nums tracking-wide" dir="ltr">{nextInvNo}</span>
									</div>
								)}
								<div className="min-w-0">
									<label className="label !text-[11px] !mb-1.5">{t("common.branch", { defaultValue: "Branch" })}</label>
									<select className="input text-sm py-2" value={invoiceBranch} disabled={!!lockBranch} onChange={(e) => setInvoiceBranch(e.target.value)}>
										<option value="">
											{access?.shift?.branch_id
												? `${t("pos.shiftBranch", { defaultValue: "Shift branch" })} — ${(i18n.language?.startsWith("ar") ? branches.find((b) => b.id === access.shift.branch_id)?.name_ar : branches.find((b) => b.id === access.shift.branch_id)?.name_en) || ""}`
												: t("common.none")}
										</option>
										{branches.map((b) => (
											<option key={b.id} value={b.id}>{b.code} - {i18n.language?.startsWith("ar") ? b.name_ar || b.name_en : b.name_en}</option>
										))}
									</select>
								</div>
															<div className="min-w-0">
									<label className="label !text-[11px] !mb-1.5">{t("invoices.referenceNo", { defaultValue: "Reference No." })}</label>
									<input className="input text-sm py-2" value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
								</div>
								<div className="min-w-0">
									<label className="label !text-[11px] !mb-1.5">{t("common.date", { defaultValue: "Date" })}</label>
									<input type="date" className="input text-sm py-2" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
								</div>
								<div className="min-w-0">
									<label className="label !text-[11px] !mb-1.5">{t("invoices.dueDate", { defaultValue: "Due Date" })}</label>
									<input type="date" className="input text-sm py-2" value={dueDate} min={invoiceDate} onChange={(e) => setDueDate(e.target.value)} />
								</div>
								<div className="min-w-0">
									<label className="label !text-[11px] !mb-1.5">{t("pos.salesPerson", { defaultValue: "Sales person" })}</label>
									<select className="input text-sm py-2" value={salespersonId} disabled={!!lockSalesperson} onChange={(e) => setSalespersonId(e.target.value)}>
										<option value="">—</option>
										{salesPeople.filter((sp) => { const br = invoiceBranch || access?.shift?.branch_id; return !br || !sp.branch_id || sp.branch_id === br; }).map((sp) => <option key={sp.id} value={sp.id}>{i18n.language?.startsWith("ar") ? sp.name_ar || sp.name_en : sp.name_en}</option>)}
									</select>
								</div>
<div className="col-span-full grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-sky-200 dark:border-sky-900/40">
<div className="md:col-span-2">
								<div className="flex items-center justify-between mb-2">
									<label className="flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400 uppercase tracking-wide">
										<Users size={13} />
										{t("common.client")}
									</label>
									{!clientId && (
										<button
											type="button"
											onClick={() => setNewClientOpen(true)}
											className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1 hover:underline">
											<UserPlus size={13} />
											{t("pos.newCustomer")}
										</button>
									)}
								</div>
								{clientId ? (
									<div
										className={`flex items-center justify-between gap-2 input text-sm py-2 ${clientDue[clientId] > 0 ? "cursor-pointer" : ""}`}
										title={clientDue[clientId] > 0 ? t("pos.dblClickStatement", { defaultValue: "Double-click to open the account statement" }) : undefined}
										onDoubleClick={() => { if (clientDue[clientId] > 0) window.open(`/clients/${clientId}/statement`, "_blank"); }}>
										<span className="truncate">
											{clients.find((c) => c.id === clientId)?.name_en}
											{clients.find((c) => c.id === clientId)?.phone
												? ` — ${clients.find((c) => c.id === clientId).phone}`
												: ""}
										</span>
										{clientDue[clientId] > 0 && (
											<span className="shrink-0 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold px-2 py-0.5 whitespace-nowrap">
												{t("pos.dueBalance", { defaultValue: "Due balance" })}: {money(clientDue[clientId])}
											</span>
										)}
										<button
											type="button"
											onClick={() => {
												setClientId("");
												setClientSearch("");
											}}
											className="text-xs font-semibold text-slate-400 hover:text-red-500 shrink-0">
											{t("common.change")}
										</button>
									</div>
								) : (
									<div className="relative">
										{!clientSearch && <Search
											size={14}
											className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 pointer-events-none"
										/>}
										<input
											className={`input text-sm py-2 ${clientSearch ? "" : "!ps-9"}`}
											placeholder={t("pos.searchCustomerHint")}
											value={clientSearch}
											onChange={(e) => setClientSearch(e.target.value)}
											onKeyDown={handleClientSearchKeyDown}
										/>
										{clientSearch.trim() && filteredClients.length > 0 && (
											<div className="absolute z-10 mt-1 w-full max-h-56 overflow-auto rounded-lg border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 shadow-lg">
												{filteredClients.map((c, i) => (
													<button
														type="button"
														key={c.id}
														onClick={() => {
															pickClient(c.id);
															setClientSearch("");
														}}
														className={`w-full text-start px-3 py-2 text-sm flex items-center justify-between gap-2 transition-colors ${i === 0 ? "bg-slate-100 dark:bg-navy-800" : "hover:bg-slate-50 dark:hover:bg-navy-800"}`}>
														<span className="truncate">{c.name_en}</span>
														<span className="text-xs text-slate-400 shrink-0 flex items-center gap-2">
															{clientDue[c.id] > 0 && <span className="rounded-full bg-rose-100 text-rose-700 font-bold px-2 py-0.5">{t("pos.due", { defaultValue: "Due" })}: {money(clientDue[c.id])}</span>}
															{c.phone || "-"}
														</span>
													</button>
												))}
											</div>
										)}
										{clientSearch.trim() && filteredClients.length === 0 && (
											<div className="absolute z-10 mt-1 w-full rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-3 py-2">
												<p className="text-xs text-amber-600">
													{t("pos.noMatchesCreateNew")}
												</p>
											</div>
										)}
									</div>
								)}
</div>
<div>
								<label className="flex items-center gap-1.5 text-xs font-bold text-violet-700 dark:text-violet-400 uppercase tracking-wide mb-2">
									<CalendarClock size={13} />
									{t("invoices.deliveryDate")}
								</label>
								<input
									type="date"
									min={todayStr()}
									className="input text-sm py-2"
									value={deliveryDate}
									onChange={(e) => setDeliveryDate(e.target.value)}
								/>
</div>
<div className="md:col-span-3">
									<label className="label !text-[11px] !mb-1.5">{t("invoices.deliveryAddress", { defaultValue: "Delivery Address" })}</label>
									<textarea
										rows={1}
										className="input text-sm py-2"
										value={deliveryAddress}
										onChange={(e) => setDeliveryAddress(e.target.value)}
										placeholder={t("invoices.deliveryAddressHint", { defaultValue: "Where this order should be delivered (prefilled from the client's address, editable)" })}
									/>
</div>
</div>
								</div>
<div className="rounded-xl border border-slate-100 dark:border-navy-800 p-3 bg-pink-50/40 dark:bg-pink-950/10 col-span-2 lg:col-span-2 xl:col-span-3">
									<label className="flex items-center gap-1.5 text-xs font-bold text-pink-700 dark:text-pink-400 uppercase tracking-wide mb-2">
										<Tag size={13} />
										{t("invoices.discountCode", { defaultValue: "Discount Code" })}
									</label>
									{!hasLineDiscounts ? (
										<>
											<div className="flex gap-2">
												<input
													className="input text-sm py-2"
													value={discountCode}
													onChange={(e) => { setDiscountCode(e.target.value.toUpperCase()); setDiscountPreview(null); setDiscountError(""); }}
													disabled={!!discountPreview}
													placeholder={t("invoices.discountCodePlaceholder", { defaultValue: "Enter a code..." })}
												/>
												{discountPreview ? (
													<button type="button" onClick={removeDiscount} className="btn-ghost shrink-0">{t("invoices.removeDiscount", { defaultValue: "Remove" })}</button>
												) : (
													<button type="button" onClick={() => applyDiscount()} disabled={applyingDiscount || !discountCode.trim()} className="btn-ghost shrink-0">{t("invoices.applyDiscount", { defaultValue: "Apply" })}</button>
												)}
											</div>
											{discountPreview && <p className="text-xs text-emerald-600 mt-1.5">{t("invoices.discountAppliedAmount", { amount: money(discountPreview.discount_amount) })}</p>}
											{discountError && <p className="text-xs text-red-500 mt-1.5">{discountError}</p>}
											<p className="text-xs text-slate-400 mt-1.5">{t("invoices.invoiceDiscountHint", { defaultValue: "Applies to the whole invoice. Leave blank if you're applying codes on individual lines instead." })}</p>
										</>
									) : (
										<p className="text-xs text-slate-400">{t("invoices.lineDiscountHint", { defaultValue: "Discount codes are applied on individual lines." })}</p>
									)}
								</div>
								<div className="rounded-xl border border-slate-100 dark:border-navy-800 p-3 bg-slate-50/60 dark:bg-navy-900/40 col-span-2 lg:col-span-2 xl:col-span-3">
									<label className="label !text-[11px] !mb-1.5">{t("common.notes", { defaultValue: "Notes" })}</label>
									<textarea rows={1} className="input text-sm py-2 resize-none" value={invoiceNotes} onChange={(e) => setInvoiceNotes(e.target.value)} />
								</div>
<div className="rounded-xl border border-slate-100 dark:border-navy-800 px-3 py-2.5 bg-indigo-50/40 dark:bg-indigo-950/10 col-span-2 lg:col-span-4 xl:col-span-6">
<div className="flex items-center gap-3">
								<label className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wide mb-0 shrink-0 whitespace-nowrap">
									<FileText size={13} />
									{t("pos.quickAddByCode")}
								</label>
								<div className="relative flex-1 min-w-0">
									{!codeEntry && <Search
										size={14}
										className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 pointer-events-none"
									/>}
									<input
										ref={codeInputRef}
										autoFocus
										className={`input text-sm py-2 ${codeEntry ? "" : "!ps-9"}`}
										placeholder={t("pos.quickAddByCodeHint")}
										value={codeEntry}
										onChange={(e) => setCodeEntry(e.target.value)}
										onKeyDown={(e) => {
											if (e.key === "Enter") {
												e.preventDefault();
												addByCode();
											}
										}}
									/>
									{!!codeEntry.trim() && !!codeSuggestions.length && (
										<div className="absolute z-30 top-full mt-1 start-0 end-0 card p-1.5 max-h-56 overflow-y-auto shadow-lg">
											{codeSuggestions.map((p) => (
												<button
													key={p.id}
													onMouseDown={() => pickSuggestion(p)}
													disabled={Number(p.available_quantity) <= 0}
													className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-navy-900 text-start disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
													<div className="min-w-0">
														<p className="text-sm font-medium text-navy-900 dark:text-white truncate">
															{p.name_en}
														</p>
														<p className="text-[11px] text-slate-400">
															{p.code}
														</p>
													</div>
													<div className="text-end shrink-0">
														<p className="text-sm font-semibold text-navy-900 dark:text-white">
															{money(p.selling_price)}
														</p>
														<p className="text-[11px] text-slate-400">
															{p._mfg ? <span className="text-amber-600">{t("pos.mfgItems", { defaultValue: "Manufacture item" })}</span> : Number(p.available_quantity) > 0 ? <>{Number(p.available_quantity)}{" "}{t("pos.available")}</> : <span className="text-rose-500">{t("pos.outOfStock")}{p.other_stores > 0 && <> — {p.other_stores} {t("pos.inOtherStores", { defaultValue: "in other stores (transfer to this branch)" })}</>}</span>}
														</p>
													</div>
												</button>
											))}
										</div>
									)}
								</div>
</div>

								{false && isManufactureOrder && (
									<div className="mt-3 rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/10 p-3">
										<div className="flex items-center justify-between gap-2 mb-2">
											<p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 uppercase tracking-wide"><Factory size={13} />{t("pos.mfgItems", { defaultValue: "Manufacture items" })}</p>
											<input className="input !py-1 text-xs !w-40" placeholder={t("common.search", { defaultValue: "Search..." })} value={mfgSearch} onChange={(e) => setMfgSearch(e.target.value)} />
										</div>
										<div className="flex flex-wrap gap-1.5 mb-2">
											{[{ id: "", name_en: t("common.all", { defaultValue: "All" }), name_ar: t("common.all", { defaultValue: "All" }) }, ...mfgCategories].map((c) => (
												<button type="button" key={c.id || "all"} onClick={() => setMfgCat(c.id)}
													className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${mfgCat === c.id ? "bg-amber-500 text-white border-amber-500" : "bg-white dark:bg-navy-900 text-slate-600 border-slate-200 dark:border-navy-700"}`}>
													{i18n.language?.startsWith("ar") ? c.name_ar || c.name_en : c.name_en}
												</button>
											))}
										</div>
										<div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto">
											{mfgShown.map((m) => (
												<button type="button" key={m.id} onClick={() => addMfgItem(m)}
													className="text-start rounded-lg bg-white dark:bg-navy-900 border border-slate-100 dark:border-navy-800 px-2.5 py-2 hover:border-amber-400 transition-colors">
													<p className="text-xs font-semibold text-navy-900 dark:text-white truncate">{i18n.language?.startsWith("ar") ? m.name_ar || m.name_en : m.name_en}</p>
													<p className="text-[11px] text-slate-400 truncate">{[m.color, m.size, (m.height || m.length) ? `${m.height ?? "—"}×${m.length ?? "—"} ${m.dimension_unit}` : ""].filter(Boolean).join(" · ") || m.code}</p>
													<p className="text-xs font-bold text-amber-600 mt-0.5">{money(m.selling_price)}</p>
												</button>
											))}
											{!mfgShown.length && <p className="col-span-2 text-xs text-slate-400 py-2 text-center">{t("pos.noMfgItems", { defaultValue: "No manufacture items." })}</p>}
										</div>
									</div>
								)}

								{isManufactureOrder && attachFiles.length + savedAttachments.length > 0 && (
										<p className="flex items-center gap-1.5 mt-2 text-xs font-medium text-indigo-600">
											<Paperclip size={13} className="shrink-0" />
											{attachFiles.length + savedAttachments.length} {t("pos.attachedFiles", { defaultValue: "attached file(s)" })}
										</p>
									)}
									{isManufactureOrder && (
										<p className="flex items-center gap-1.5 mt-2 text-xs font-medium text-amber-600">
										<Factory size={13} className="shrink-0" />
										<span className="truncate">
											{t("pos.railManufactureOrder")}
											{manufacturerId
												? ` — ${manufacturers.find((m) => m.id === manufacturerId)?.name_en || ""}`
												: ""}
										</span>
									</p>
								)}
							</div>
						</div>

						<div className="flex-1 overflow-y-auto max-h-[38vh] mb-2 border border-slate-100 dark:border-navy-800 rounded-xl">
							<table className="w-full text-sm">
								<thead>
									<tr className="bg-slate-50 dark:bg-navy-900 text-[11px] uppercase tracking-wide text-slate-500 sticky top-0">
										<th className="text-start py-2.5 px-3 font-bold">
											{t("pos.colCode")}
										</th>
										<th className="text-start py-2.5 px-3 font-bold">
											{t("pos.colDescription")}
										</th>
										<th className="text-center py-2.5 px-3 font-bold">
											{t("pos.colQty")}
										</th>
										<th className="text-end py-2.5 px-3 font-bold">
											{t("pos.colPrice")}
										</th>
										<th className="text-end py-2.5 px-3 font-bold">
											{t("pos.colTotal")}
										</th>
										<th className="py-2.5 px-2"></th>
									</tr>
								</thead>
								<tbody>
									{cart.map((l) => (
<Fragment key={l.item.id}>
<tr
											onClick={() => !l.item.is_manufacture && setActiveItemId(l.item.id)}
											className={`border-t border-slate-100 dark:border-navy-800 transition-colors ${activeItemId === l.item.id ? "bg-indigo-50/60 dark:bg-navy-800" : "hover:bg-slate-50/70 dark:hover:bg-navy-900/50"}`}>
											<td className="py-2 px-3 text-slate-400 whitespace-nowrap">
												{l.item.code}
											</td>
											<td className="py-2 px-3 min-w-0">
<div className="flex items-center gap-2 flex-wrap">
												<input
														className="input !py-1.5 text-sm flex-1 min-w-[180px]"
														value={l.description ?? l.item.name_en}
														onChange={(e) => updateCartLine(l.item.id, { description: e.target.value })}
													/>
<div className="flex flex-wrap items-center gap-1.5 shrink-0">
			{!l.item.is_manufacture && (
				<label className={`inline-flex items-center gap-1 !text-[11px] leading-none font-bold px-2.5 py-1 rounded-full border cursor-pointer select-none transition-colors ${l.is_gift ? "bg-pink-500 border-pink-500 text-white" : "bg-white dark:bg-navy-900 border-pink-200 text-pink-600 hover:bg-pink-50"}`}>
					<input type="checkbox" className="hidden" checked={!!l.is_gift}
						onChange={(e) => updateCartLine(l.item.id, e.target.checked
							? { is_gift: true, gift_orig_price: Number(l.unit_price), unit_price: 0, discount_code: "", discount_preview: null, discount_error: "" }
							: { is_gift: false, unit_price: Number(l.gift_orig_price ?? l.item.selling_price ?? 0) })} />
					🎁 {t("pos.giftShort", { defaultValue: "Gift" })}
				</label>
			)}
			{!l.item.is_manufacture && (
				<>
					<label className={`inline-flex items-center gap-1 !text-[11px] leading-none font-bold px-2.5 py-1 rounded-full border cursor-pointer select-none transition-colors ${!(l.is_booked && deliveryDate) ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-navy-900 border-emerald-200 text-emerald-700 hover:bg-emerald-50"}`}>
						<input type="checkbox" className="hidden" checked={!(l.is_booked && deliveryDate)}
							onChange={() => updateCartLine(l.item.id, { is_booked: !(l.is_booked && deliveryDate) })} />
						<Truck size={13} />
						{t("pos.directShort", { defaultValue: "Direct" })}
					</label>
					
					{!(l.is_booked && deliveryDate) && Number(l.quantity) > Number(l.item.available_quantity) && (
						<span className="text-xs font-bold text-rose-600 bg-rose-50 rounded-full px-3 py-1.5">
							⚠ {t("pos.noStockDirect", { defaultValue: "Not enough stock for direct delivery" })} — {t("items.available", { defaultValue: "Available" })}: {Number(l.item.available_quantity)}
						</span>
					)}
				</>
			)}
			{!discountPreview && (
				<div className="flex items-center gap-1.5">
					<Tag size={12} className="text-slate-400 shrink-0" />
					<input
						className="input !py-1 text-xs !w-36"
						value={l.discount_code}
						disabled={!!l.discount_preview}
						placeholder={t("invoices.discountCodePlaceholder", { defaultValue: "Enter a code..." })}
						onChange={(e) => updateCartLine(l.item.id, { discount_code: e.target.value.toUpperCase(), discount_preview: null, discount_error: "" })}
					/>
					{l.discount_preview ? (
						<>
							<span className="text-xs text-emerald-600">{t("invoices.discountAppliedAmount", { amount: money(l.discount_preview.discount_amount) })}</span>
							<button type="button" onClick={() => removeLineDiscount(l.item.id)} className="p-1 rounded hover:bg-red-50 text-red-500"><X size={13} /></button>
						</>
					) : (
						<button type="button" onClick={() => applyLineDiscount(l)} disabled={!l.discount_code.trim()} className="btn-ghost !py-1 !px-2 text-xs">
							{t("invoices.applyDiscount", { defaultValue: "Apply" })}
						</button>
					)}
					{l.discount_error && <span className="text-xs text-red-500">{l.discount_error}</span>}
				</div>
			)}
</div>
</div>
													{!l.item.is_manufacture && (
														<p className="text-[10px] text-slate-400 mt-0.5">
															{t("items.available", { defaultValue: "Available" })}:{" "}
															<b className={Number(l.item.available_quantity) - Number(l.quantity) < 0 ? "text-rose-600" : "text-emerald-600"}>{Number(l.item.available_quantity)}</b>
															{" · "}{t("items.afterSale", { defaultValue: "After sale" })}:{" "}
															<b>{Number(l.item.available_quantity) - Number(l.quantity)}</b>
														</p>
													)}
											</td>
											<td className="py-2 px-3">
												<div className="flex items-center gap-1 justify-center">
													<button
														onClick={() => changeQty(l.item.id, -1)}
														className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 transition-colors">
														<Minus size={11} />
													</button>
													<span className="w-7 text-center font-semibold">
														{l.quantity}
													</span>
													<button
														onClick={() => changeQty(l.item.id, 1)}
														className="w-6 h-6 flex items-center justify-center rounded-full bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 transition-colors">
														<Plus size={11} />
													</button>
												</div>
											</td>
											<td className="py-2 px-3 text-end whitespace-nowrap">
													<input
														type="number"
														step="0.001"
														className="input !py-1.5 text-sm text-end !w-28"
														value={l.unit_price}
														onChange={(e) =>
															updateCartLine(l.item.id, {
																unit_price: e.target.value,
																discount_preview: null,
															})
														}
													/>
												</td>
											<td className="py-2 px-3 text-end font-bold text-navy-900 dark:text-white whitespace-nowrap">
												{money(l.quantity * l.unit_price - Number(l.discount_preview?.discount_amount || 0))}
											</td>
											<td className="py-2 px-2">
												<button
													onClick={() => removeLine(l.item.id)}
													className="w-7 h-7 flex items-center justify-center rounded-lg bg-red-50 dark:bg-red-950 text-red-500 hover:bg-red-100 dark:hover:bg-red-900 transition-colors">
													<Trash2 size={13} />
												</button>
											</td>
										</tr>
{isManufactureOrder && l.item.is_manufacture && (
<tr className="bg-slate-50/50 dark:bg-navy-900/30">
	<td colSpan={6} className="px-3 pb-2.5 pt-0">
		{l.item.is_manufacture && l.item.prices?.length > 0 && (
			<div className="flex items-center gap-2 mb-1.5">
				<Factory size={13} className="text-amber-600" />
				<select className="input !py-1 text-xs !w-auto" value={l.manufacturer_id || ""}
					onChange={(e) => {
						const q = l.item.prices.find((x) => x.manufacturer_id === e.target.value);
						updateCartLine(l.item.id, { manufacturer_id: e.target.value, ...(q ? { unit_price: Number(q.selling_price) } : {}) });
					}}>
					{l.item.prices.map((q) => {
						const mm = manufacturers.find((x) => x.id === q.manufacturer_id);
						return <option key={q.manufacturer_id} value={q.manufacturer_id}>{mm ? (i18n.language?.startsWith("ar") ? mm.name_ar || mm.name_en : mm.name_en) : "—"} — {money(q.selling_price)}</option>;
					})}
				</select>
			</div>
		)}
		<button type="button" onClick={() => updateCartLine(l.item.id, { mfg_open: !l.mfg_open })}
			className="flex items-center gap-1 text-xs font-semibold text-amber-600 hover:text-amber-700">
			{l.mfg_open ? <Minus size={13} /> : <Plus size={13} />}
			{t("pos.addDetails", { defaultValue: "Details (size, height, color, notes)" })}
			{!l.mfg_open && Object.values(l.mfg_details || {}).some(Boolean) && <span className="text-[10px] text-slate-400">✓</span>}
		</button>
		{l.mfg_open && (
			<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
				{[["size", t("pos.mfgSize", { defaultValue: "Size" })], ["height", t("pos.mfgHeight", { defaultValue: "Height" })], ["color", t("pos.mfgColor", { defaultValue: "Color" })]].map(([k, lab]) => (
					<input key={k} className="input !py-1 text-xs" placeholder={lab} value={l.mfg_details?.[k] || ""}
						onChange={(e) => updateCartLine(l.item.id, { mfg_details: { ...(l.mfg_details || {}), [k]: e.target.value } })} />
				))}
				<textarea rows={1} className="input !py-1 text-xs col-span-2 sm:col-span-4" placeholder={t("pos.mfgExtra", { defaultValue: "Extra details" })} value={l.mfg_details?.notes || ""}
					onChange={(e) => updateCartLine(l.item.id, { mfg_details: { ...(l.mfg_details || {}), notes: e.target.value } })} />
			</div>
		)}
	</td>
</tr>
)}
<tr aria-hidden="true" className="h-1.5"><td colSpan={6} className="p-0" /></tr>
</Fragment>
))}
								</tbody>
							</table>
							{!cart.length && (
								<div className="text-center py-12">
									<ShoppingCart
										size={28}
										className="mx-auto text-slate-300 dark:text-navy-700 mb-2"
									/>
									<p className="text-sm text-slate-400">{t("pos.emptyCart")}</p>
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center justify-between gap-3 pt-1">
							<div>
								{discountPreview && (
									<p className="text-xs text-slate-400 line-through">
										{money(total)}
									</p>
								)}
								<div className="flex items-baseline gap-2">
									<span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
										{t("common.total")}
									</span>
									<span className="font-extrabold text-2xl text-navy-900 dark:text-white">
										{money(netTotal)}
									</span>
								</div>
							</div>
							<div className="flex items-center gap-2">
								<button
									onClick={hold}
									disabled={!cart.length}
									className="btn-ghost flex items-center justify-center gap-1.5 text-sm py-2.5 px-4 disabled:opacity-40">
									<PauseCircle size={16} />
									{t("pos.hold")}
								</button>
								<button
									onClick={() => setPayOpen(true)}
									disabled={!cart.length}
									className="btn-primary flex items-center justify-center gap-1.5 text-sm py-2.5 px-6 font-bold shadow-md hover:shadow-lg transition-shadow disabled:opacity-40">
									<CreditCard size={16} />
									{t("pos.pay")}
								</button>
							</div>
						</div>
						{(() => {
							const a = cart.find((l) => l.item.id === activeItemId);
							return a ? (
								<div className="mt-3">
									<ItemStockStrip itemId={a.item.id} name={a.item.name_en} branchId={null} hideCost qtyInCart={Number(a.quantity)} sellingPrice={a.item.selling_price} />
								</div>
							) : null;
						})()}
					</div>
				</div>

			</div>
			</div>
			<InventorySearchModal
				open={inventoryOpen}
				onClose={() => setInventoryOpen(false)}
				t={t}
				inventoryTab={inventoryTab}
				setInventoryTab={setInventoryTab}
				query={query}
				setQuery={setQuery}
				products={products}
				addToCart={addToCart}
			/>
			<HeldSalesModal
				open={heldOpen}
				onClose={() => setHeldOpen(false)}
				t={t}
				held={held}
				canVoid={canVoid}
				resumeHeld={resumeHeld}
				setVoidTarget={setVoidTarget}
			/>
			<DeliveryModal
				open={deliveryOpen}
				onClose={() => setDeliveryOpen(false)}
				t={t}
				deliveryDate={deliveryDate}
				setDeliveryDate={setDeliveryDate}
				deliveryAddress={deliveryAddress}
				setDeliveryAddress={setDeliveryAddress}
				todayStr={todayStr}
			/>
			<ManufactureOrderModal
				open={manufactureOrderOpen}
				onClose={() => setManufactureOrderOpen(false)}
				t={t}
				isManufactureOrder={isManufactureOrder}
				setIsManufactureOrder={setIsManufactureOrder}
				manufacturerId={manufacturerId}
				setManufacturerId={setManufacturerId}
				manufacturers={manufacturers}
				attachFiles={attachFiles}
				setAttachFiles={setAttachFiles}
				savedAttachments={savedAttachments}
				setSavedAttachments={setSavedAttachments}
			/>
			<CouponsModal
				open={couponsOpen}
				onClose={() => setCouponsOpen(false)}
				t={t}
				discountCode={discountCode}
				setDiscountCode={setDiscountCode}
				applyDiscount={applyDiscount}
				applyingDiscount={applyingDiscount}
				discountError={discountError}
				discountCodes={discountCodes}
			/>
			<PaymentModal
				open={payOpen}
				onClose={() => setPayOpen(false)}
				t={t}
				netTotal={netTotal}
				activePaymentMethods={activePaymentMethods}
				tenderAmounts={tenderAmounts}
				setTenderAmounts={setTenderAmounts}
				tenderRefs={tenderRefs}
				setTenderRefs={setTenderRefs}
				canCredit={canCredit}
				creditAmount={creditAuto > 0 ? creditAuto.toFixed(3) : ""}
				setCreditAmount={setCreditAmount}
				clientId={clientId}
				tenderTotal={tenderTotal}
				paying={paying}
				submitPayment={submitPayment}
			/>
			<CloseShiftModal
				open={closeOpen}
				onClose={() => setCloseOpen(false)}
				t={t}
				countedCash={countedCash}
				setCountedCash={setCountedCash}
				doCloseShift={doCloseShift}
			/>
			<ConfirmDialog
				open={!!voidTarget}
				onCancel={() => setVoidTarget(null)}
				onConfirm={confirmVoid}
				message={t("pos.confirmVoid")}
				confirmLabel={t("pos.void")}
			/>
			<NewClientModal
				open={newClientOpen}
				onClose={() => setNewClientOpen(false)}
				t={t}
				newClient={newClient}
				setNewClient={setNewClient}
				savingClient={savingClient}
				createQuickClient={createQuickClient}
			/>
			<HistoryModal
				open={historyOpen}
				onClose={() => setHistoryOpen(false)}
				t={t}
				historyFilters={historyFilters}
				setHistoryFilters={setHistoryFilters}
				loadHistory={loadHistory}
				historyLoading={historyLoading}
				historyRows={historyRows}
				canRefund={canRefund}
				printHistoryInvoice={printHistoryInvoice}
				setRefundTarget={setRefundTarget}
				todayStr={todayStr}
			/>
			<ReturnModal
				invoiceId={refundTarget?.id}
				onClose={() => setRefundTarget(null)}
				onDone={() => loadHistory()}
			/>
			<InvoiceSuccessModal
				invoiceId={completedInvoiceId}
				onClose={() => setCompletedInvoiceId(null)}
				t={t}
				activeCompany={activeCompany}
			/>
		</div>
	);
}
