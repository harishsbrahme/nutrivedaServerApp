export interface Payout {
    kitchenId: number;
    amount: number;
    paidAt: Date;
    reference?: string;
}

export interface EarningIssue {
    kitchenId: number;
    month: string;
    message: string;
    status: "open" | "resolved";
}
