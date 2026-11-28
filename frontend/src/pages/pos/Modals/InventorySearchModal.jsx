import { Search, X, Boxes } from "lucide-react";

const money = (n) => Number(n || 0).toFixed(3);

export default function InventorySearchModal({
	open,
	onClose,
	t,
	inventoryTab,
	setInventoryTab,
	query,
	setQuery,
	products,
	addToCart,
}) {
	if (!open) return null;
	return (
		<>
			<div
				className="fixed inset-0 bg-navy-950/40 backdrop-blur-sm z-40"
				onClick={onClose}
			/>
			<div className="fixed z-50 inset-0 flex items-center justify-center p-4">
				<div className="card p-4 max-w-5xl w-full max-h-[85vh] flex flex-col">
					<div className="flex items-center justify-between mb-3">
						<p className="font-bold text-navy-900 dark:text-white flex items-center gap-2">
							<Boxes size={16} />
							{t("pos.searchFullInventory")}
						</p>
						<button onClick={onClose}>
							<X size={18} />
						</button>
					</div>
					<div className="flex gap-1.5 mb-3">
						<button
							onClick={() => setInventoryTab("branch")}
							className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${inventoryTab === "branch" ? "bg-navy-900 text-white dark:bg-white dark:text-navy-900" : "bg-slate-100 dark:bg-navy-800 text-slate-500"}`}>
							{t("pos.tabBranchInventory")}
						</button>
						<button
							onClick={() => setInventoryTab("main")}
							className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${inventoryTab === "main" ? "bg-navy-900 text-white dark:bg-white dark:text-navy-900" : "bg-slate-100 dark:bg-navy-800 text-slate-500"}`}>
							{t("pos.tabMainInventory")}
						</button>
					</div>
					<div className="relative mb-3">
						<Search
							size={14}
							className="absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400"
						/>
						<input
							className="input !ps-8 text-sm"
							placeholder={t("pos.searchProducts")}
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							autoFocus
						/>
					</div>
					<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 overflow-y-auto pe-1 pb-1">
						{products.map((p) => {
							const av = Number(p.available_quantity);
							const out = av <= 0;
							const low = !out && av <= 5;
							const tone = out ? "bg-rose-500" : low ? "bg-amber-500" : "bg-emerald-500";
							return (
								<button
									key={p.id}
									onClick={() => addToCart(p)}
									disabled={out}
									className="group relative flex flex-col text-start rounded-2xl border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-3 min-h-[112px] hover:border-indigo-400 hover:shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:border-slate-200 disabled:hover:shadow-none">
									<p className="font-semibold text-[13px] leading-snug text-navy-900 dark:text-white line-clamp-2 min-h-[2.4em]" title={p.name_en}>
										{p.name_en}
									</p>
									<p className="mt-0.5 text-[11px] font-mono text-slate-400 truncate">{p.code}</p>
									<div className="mt-auto pt-2 flex items-end justify-between gap-2">
										<span className="text-base font-extrabold text-navy-900 dark:text-white tabular-nums">{money(p.selling_price)}</span>
										<span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 tabular-nums" title={t("pos.available")}>
											<span className={`w-2 h-2 rounded-full ${tone}`} />
											{out ? t("pos.outOfStock") : av}
										</span>
									</div>
									{Number(p.booked_quantity) > 0 && (
										<span className="absolute top-2 end-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/40">
											{Number(p.booked_quantity)} {t("items.booked")}
										</span>
									)}
								</button>
							);
						})}
						{!products.length && (
							<p className="col-span-full text-center text-sm text-slate-400 py-8">
								{t("pos.noProducts")}
							</p>
						)}
					</div>
				</div>
			</div>
		</>
	);
}
