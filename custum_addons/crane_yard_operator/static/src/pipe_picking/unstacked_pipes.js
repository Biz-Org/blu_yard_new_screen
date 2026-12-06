/** @odoo-module **/

import { Component, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { CraneYardNav } from "@crane_yard_operator/crane_nav/crane_nav";
import { getPipePyramidState } from "@crane_yard_operator/pipe_picking/pipe_picking";
import {
    ALLOCATED_BIN_ID,
    TEMP_PIPE_BIN_ID,
    enrichBin,
    pipeYardState,
    syncTempBinQuantity,
} from "@crane_yard_operator/pipe_picking/pipe_yard_data";

/**
 * Widest row on the bottom. Each row above is exactly one pipe shorter,
 * so every upper pipe sits in the gap between two pipes below.
 * 20 pipes → 2+3+4+5+6. 10 pipes → 1+2+3+4. 35 pipes → 2+3+4+5+6+7+8.
 */
export function pyramidRowSizes(count) {
    if (count <= 0) {
        return [];
    }
    let base = 1;
    while ((base * (base + 1)) / 2 < count) {
        base += 1;
    }
    const bottomUp = [];
    let left = count;
    for (let width = base; width >= 1 && left > 0; width--) {
        const take = Math.min(width, left);
        bottomUp.push(take);
        left -= take;
    }
    return bottomUp.reverse();
}

export class UnstackedPipes extends Component {
    static template = "crane_yard_operator.UnstackedPipes";
    static components = { CraneYardNav };
    static props = ["*"];

    setup() {
        this.pyramid = useState(getPipePyramidState());
        this.yard = useState(pipeYardState);
    }

    get navKey() {
        return "unstacked_pipes";
    }

    get originalBin() {
        return enrichBin(this.yard.originBinId || this.yard.allocatedBinId || ALLOCATED_BIN_ID);
    }

    get tempBin() {
        return enrichBin(this.yard.tempBinId || TEMP_PIPE_BIN_ID);
    }

    /**
     * Pipes the Unstack crane has actually placed on the rack.
     * Rack order is the unstack order. Each id is shown once.
     */
    get unstackedPipes() {
        const seen = new Set();
        const pipes = [];
        for (const id of this.pyramid.rack) {
            if (seen.has(id)) {
                continue;
            }
            const pipe = this.pyramid.pipes[id];
            if (pipe && pipe.location === "rack") {
                seen.add(id);
                pipes.push(pipe);
            }
        }
        return pipes;
    }

    get unstackedCount() {
        return this.unstackedPipes.length;
    }

    get canReturn() {
        return this.unstackedCount > 0 && !this.pyramid.busy;
    }

    get pyramidBase() {
        const rows = this.pyramidRows;
        return rows.length ? rows[rows.length - 1].pipes.length : 1;
    }

    get pyramidRows() {
        const pipes = this.unstackedPipes;
        const sizes = pyramidRowSizes(pipes.length);
        const rows = [];
        let index = 0;
        sizes.forEach((size, rowIndex) => {
            rows.push({
                key: `row-${rowIndex}`,
                pipes: pipes.slice(index, index + size),
            });
            index += size;
        });
        return rows;
    }

    returnPipes() {
        if (!this.canReturn) {
            return;
        }
        const ids = [...this.pyramid.rack];
        for (const id of ids) {
            const pipe = this.pyramid.pipes[id];
            if (!pipe || pipe.location !== "rack") {
                continue;
            }
            if (!this.restorePipe(pipe)) {
                continue;
            }
            const rackIndex = this.pyramid.rack.indexOf(id);
            if (rackIndex >= 0) {
                this.pyramid.rack.splice(rackIndex, 1);
            }
        }
        syncTempBinQuantity(this.pyramid.rack.length);
    }

    restorePipe(pipe) {
        const taken = (row, col) =>
            Object.values(this.pyramid.pipes).some(
                (other) => other.location === "pyramid" && other.row === row && other.col === col
            );
        let row = pipe.homeRow;
        let col = pipe.homeCol;
        if (taken(row, col)) {
            const slots = Object.values(this.pyramid.pipes)
                .map((other) => ({ row: other.homeRow, col: other.homeCol }))
                .sort((a, b) => a.row - b.row || a.col - b.col);
            const open = slots.find((slot) => !taken(slot.row, slot.col));
            if (!open) {
                return false;
            }
            row = open.row;
            col = open.col;
            pipe.homeRow = row;
            pipe.homeCol = col;
        }
        pipe.row = row;
        pipe.col = col;
        pipe.location = "pyramid";
        return true;
    }
}

registry.category("actions").add("crane_yard_operator.unstacked_pipes", UnstackedPipes);
