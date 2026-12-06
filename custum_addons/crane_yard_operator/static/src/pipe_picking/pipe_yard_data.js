/** @odoo-module **/

import { reactive } from "@odoo/owl";

/**
 * Shared pipe-yard bin map used by Pipe Yard Top View / Bin Operation View.
 * 20 bins in a fixed 4×5 top-view layout (no aisle labels).
 */

export const PIPE_YARD_LAYOUT = [
    ["BIN-01", "BIN-02", "BIN-03", "BIN-04", "BIN-05"],
    ["BIN-06", "BIN-07", "BIN-08", "BIN-09", "BIN-10"],
    ["BIN-11", "BIN-12", "BIN-13", "BIN-14", "BIN-15"],
    ["BIN-16", "BIN-17", "BIN-18", "BIN-19", "BIN-20"],
];

export const PIPE_YARD_BIN_COUNT = PIPE_YARD_LAYOUT.reduce((n, row) => n + row.length, 0);

const POS = {};
PIPE_YARD_LAYOUT.forEach((row, r) => {
    row.forEach((id, c) => {
        POS[id] = { row: r, col: c };
    });
});

/** Allocated source for current pipe picking demo. */
export const ALLOCATED_BIN_ID = "BIN-06";
/** Fallback only. The live temporary bin is the nearby bin with the fewest pipes. */
export const TEMP_PIPE_BIN_ID = "BIN-12";

function seedBins() {
    const seed = {
        "BIN-01": { quantity: 28, quality: "API 5L X42", status: "occupied" },
        "BIN-02": { quantity: 14, quality: "API 5L X52", status: "occupied" },
        "BIN-03": { quantity: 0, quality: "", status: "empty" },
        "BIN-04": { quantity: 40, quality: "API 5L X60", status: "occupied" },
        "BIN-05": { quantity: 10, quality: "API 5L X52", status: "occupied" },
        "BIN-06": { quantity: 36, quality: "API 5L X52", status: "allocated" },
        "BIN-07": { quantity: 6, quality: "API 5L X42", status: "occupied" },
        "BIN-08": { quantity: 18, quality: "API 5L X52", status: "occupied" },
        "BIN-09": { quantity: 0, quality: "", status: "empty" },
        "BIN-10": { quantity: 32, quality: "API 5L X65", status: "occupied" },
        "BIN-11": { quantity: 12, quality: "API 5L X52", status: "occupied" },
        "BIN-12": { quantity: 4, quality: "API 5L X52", status: "occupied" },
        "BIN-13": { quantity: 22, quality: "API 5L X60", status: "occupied" },
        "BIN-14": { quantity: 0, quality: "", status: "empty" },
        "BIN-15": { quantity: 16, quality: "API 5L X42", status: "occupied" },
        "BIN-16": { quantity: 8, quality: "API 5L X52", status: "occupied" },
        "BIN-17": { quantity: 0, quality: "", status: "empty" },
        "BIN-18": { quantity: 24, quality: "API 5L X65", status: "occupied" },
        "BIN-19": { quantity: 11, quality: "API 5L X60", status: "occupied" },
        "BIN-20": { quantity: 19, quality: "API 5L X52", status: "occupied" },
    };
    const bins = {};
    for (const [id, meta] of Object.entries(seed)) {
        const pos = POS[id];
        bins[id] = {
            id,
            number: id,
            row: pos.row,
            col: pos.col,
            quantity: meta.quantity,
            available: meta.quantity,
            quality: meta.quality,
            status: meta.status,
            capacity: 80,
        };
    }
    return bins;
}

export const pipeYardState = reactive({
    bins: seedBins(),
    allocatedBinId: ALLOCATED_BIN_ID,
    originBinId: ALLOCATED_BIN_ID,
    tempBinId: TEMP_PIPE_BIN_ID,
    tempBinLocked: false,
    selectedBinId: ALLOCATED_BIN_ID,
    view: "top", // top | bin_ops
});

export function resetPipeYard() {
    Object.assign(pipeYardState, {
        bins: seedBins(),
        allocatedBinId: ALLOCATED_BIN_ID,
        originBinId: ALLOCATED_BIN_ID,
        tempBinId: TEMP_PIPE_BIN_ID,
        tempBinLocked: false,
        selectedBinId: ALLOCATED_BIN_ID,
        view: "top",
    });
    assignTempBin();
}

export function enrichBin(id) {
    const bin = pipeYardState.bins[id];
    const isAllocated = id === pipeYardState.allocatedBinId;
    const isTemp = id === pipeYardState.tempBinId;
    const isHolding = isTemp && !!pipeYardState.tempBinLocked;
    const isSelected = id === pipeYardState.selectedBinId;
    let status = bin.status;
    if (isAllocated && status !== "picking") {
        status = "allocated";
    }
    return {
        ...bin,
        status,
        statusLabel: statusLabel(status),
        statusTone: status,
        isAllocated,
        isTemp,
        isHolding,
        isSelected,
        free: Math.max(0, bin.capacity - bin.quantity),
    };
}

function statusLabel(status) {
    return (
        {
            occupied: "Occupied",
            empty: "Empty",
            allocated: "Allocated",
            picking: "Picking In Progress",
        }[status] || status
    );
}

export function yardRows() {
    return PIPE_YARD_LAYOUT.map((row, index) => ({
        key: `row-${index}`,
        bins: row.map((id) => enrichBin(id)),
    }));
}

export function getNearbyBinIds(binId, count = 4) {
    const pos = POS[binId];
    if (!pos) {
        return [];
    }
    const scored = [];
    for (const [id, p] of Object.entries(POS)) {
        if (id === binId) {
            continue;
        }
        const dRow = Math.abs(p.row - pos.row);
        const dCol = Math.abs(p.col - pos.col);
        scored.push({
            id,
            score: Math.sqrt(dRow * dRow + dCol * dCol),
            dCol,
        });
    }
    scored.sort((a, b) => a.score - b.score || a.dCol - b.dCol || a.id.localeCompare(b.id));
    return scored.slice(0, count).map((x) => x.id);
}

/** Bins that touch the source bin, including corners. */
export function touchingBinIds(binId) {
    const pos = POS[binId];
    if (!pos) {
        return [];
    }
    return Object.keys(POS).filter((id) => {
        if (id === binId) {
            return false;
        }
        const p = POS[id];
        return Math.abs(p.row - pos.row) <= 1 && Math.abs(p.col - pos.col) <= 1;
    });
}

function baseQuantity(bin) {
    return bin._baseQuantity == null ? bin.quantity : bin._baseQuantity;
}

/**
 * Temporary bin = the touching bin that currently holds the fewest pipes.
 * A tie goes to the closer bin. The choice stays locked while pipes are out.
 */
export function chooseTempBin(originId) {
    const origin = pipeYardState.bins[originId];
    if (!origin) {
        return null;
    }
    const candidates = touchingBinIds(originId)
        .map((id) => pipeYardState.bins[id])
        .filter((bin) => bin && baseQuantity(bin) < bin.capacity);
    candidates.sort((a, b) => {
        const byQty = baseQuantity(a) - baseQuantity(b);
        if (byQty) {
            return byQty;
        }
        const da = Math.hypot(a.row - origin.row, a.col - origin.col);
        const db = Math.hypot(b.row - origin.row, b.col - origin.col);
        return da - db || a.id.localeCompare(b.id);
    });
    return candidates.length ? candidates[0].id : null;
}

export function assignTempBin() {
    const originId = pipeYardState.allocatedBinId || ALLOCATED_BIN_ID;
    pipeYardState.originBinId = originId;
    if (pipeYardState.tempBinLocked && pipeYardState.bins[pipeYardState.tempBinId]) {
        return pipeYardState.tempBinId;
    }
    const chosen = chooseTempBin(originId);
    if (chosen) {
        pipeYardState.tempBinId = chosen;
    }
    return pipeYardState.tempBinId;
}

export function operationCluster() {
    assignTempBin();
    const allocatedId = pipeYardState.allocatedBinId;
    const nearbyIds = touchingBinIds(allocatedId).sort((a, b) => {
        const byQty = baseQuantity(pipeYardState.bins[a]) - baseQuantity(pipeYardState.bins[b]);
        return byQty || a.localeCompare(b);
    });
    return {
        allocated: enrichBin(allocatedId),
        nearby: nearbyIds.map((id) => enrichBin(id)),
        all: [allocatedId, ...nearbyIds].map((id) => enrichBin(id)),
    };
}

export function selectBin(binId) {
    pipeYardState.selectedBinId = binId;
}

export function openBinOps() {
    pipeYardState.view = "bin_ops";
    pipeYardState.selectedBinId = pipeYardState.allocatedBinId;
    const bin = pipeYardState.bins[pipeYardState.allocatedBinId];
    if (bin) {
        bin.status = "picking";
    }
}

export function backToTop() {
    pipeYardState.view = "top";
}

/**
 * Pipes leave the original bin and sit in the temporary bin.
 * qty is how many are out. Zero puts both bins back to their starting counts.
 */
export function syncTempBinQuantity(qty) {
    const count = Number(qty || 0);
    assignTempBin();
    const origin = pipeYardState.bins[pipeYardState.originBinId];
    const temp = pipeYardState.bins[pipeYardState.tempBinId];
    if (origin && origin._baseQuantity == null) {
        origin._baseQuantity = origin.quantity;
    }
    if (temp && temp !== origin && temp._baseQuantity == null) {
        temp._baseQuantity = temp.quantity;
    }
    if (origin) {
        origin.quantity = Math.max(0, origin._baseQuantity - count);
        origin.available = origin.quantity;
    }
    if (temp && temp !== origin) {
        temp.quantity = temp._baseQuantity + count;
        temp.available = temp.quantity;
        if (count > 0 && temp.status === "empty") {
            temp.status = "occupied";
        }
        if (count === 0 && temp._baseQuantity === 0) {
            temp.status = "empty";
        }
    }
    pipeYardState.tempBinLocked = count > 0;
}

assignTempBin();
