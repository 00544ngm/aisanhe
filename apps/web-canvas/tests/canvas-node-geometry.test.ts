import { describe, expect, test } from "vitest";

import { CanvasNodeType, type CanvasConnection, type CanvasNodeData } from "../src/types/canvas";
import {
    GROUP_WRAP_PADDING,
    GROUP_WRAP_TOP_PADDING,
    applyGroupSelection,
    applyUngroupSelection,
    canGroupSelectedNodes,
    canUngroupSelectedNodes,
    collectGroupMemberNodes,
    findContainingGroupId,
    findGroupDropTarget,
    getConnectionTargetAnchor,
    getGroupWrapRect,
    nodeBounds,
    normalizeConnection,
    snapNodesIntoGroup,
} from "../src/lib/canvas/canvas-node-geometry";

// 画布的分组、拖拽吸附、连线方向全靠这些纯函数。它们没有 DOM 依赖，
// 但一旦算错，用户看到的是节点跳到别处 / 连线接到反方向 —— 只在交互里偶发。

let seq = 0;
function node(
    x: number,
    y: number,
    width: number,
    height: number,
    extra: { id?: string; type?: CanvasNodeType; groupId?: string } = {},
): CanvasNodeData {
    seq += 1;
    return {
        id: extra.id ?? `n${seq}`,
        type: extra.type ?? CanvasNodeType.Image,
        position: { x, y },
        width,
        height,
        metadata: extra.groupId ? { groupId: extra.groupId } : {},
    } as unknown as CanvasNodeData;
}

function group(id: string, x: number, y: number, width: number, height: number) {
    return node(x, y, width, height, { id, type: CanvasNodeType.Group });
}

function image(id: string, x: number, y: number, width = 100, height = 100, groupId?: string) {
    return node(x, y, width, height, { id, type: CanvasNodeType.Image, groupId });
}

function conn(fromNodeId: string, toNodeId: string) {
    return { id: `${fromNodeId}->${toNodeId}`, fromNodeId, toNodeId } as unknown as CanvasConnection;
}

describe("nodeBounds", () => {
    test("单节点返回自身矩形", () => {
        expect(nodeBounds([image("a", 10, 20, 100, 50)])).toEqual({ left: 10, top: 20, right: 110, bottom: 70 });
    });

    test("多节点取并集", () => {
        const b = nodeBounds([image("a", 0, 0, 100, 50), image("b", 200, 100, 50, 50)]);
        expect(b).toEqual({ left: 0, top: 0, right: 250, bottom: 150 });
    });

    test("空数组返回反向无穷（调用方需自行判空）", () => {
        expect(nodeBounds([])).toEqual({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    });
});

describe("findGroupDropTarget", () => {
    test("中心落在 group 内即命中", () => {
        const g = group("g1", 0, 0, 400, 400);
        const dragged = image("a", 100, 100);
        expect(findGroupDropTarget(new Set(["a"]), [g, dragged])?.id).toBe("g1");
    });

    test("中心在 group 外不命中", () => {
        const g = group("g1", 0, 0, 200, 200);
        const dragged = image("a", 500, 500);
        expect(findGroupDropTarget(new Set(["a"]), [g, dragged])).toBeNull();
    });

    test("拖的是 group 本身时直接返回 null（不允许嵌套分组）", () => {
        const g1 = group("g1", 0, 0, 400, 400);
        const g2 = group("g2", 50, 50, 100, 100);
        expect(findGroupDropTarget(new Set(["g2"]), [g1, g2])).toBeNull();
    });

    test("没有移动节点时返回 null", () => {
        expect(findGroupDropTarget(new Set(["nope"]), [group("g1", 0, 0, 400, 400)])).toBeNull();
    });

    test("重叠时取上层（数组靠后）的 group", () => {
        const lower = group("lower", 0, 0, 400, 400);
        const upper = group("upper", 0, 0, 400, 400);
        const dragged = image("a", 100, 100);
        expect(findGroupDropTarget(new Set(["a"]), [lower, upper, dragged])?.id).toBe("upper");
    });
});

describe("snapNodesIntoGroup", () => {
    test("超出右边界时平移回来并写入 groupId", () => {
        const g = group("g1", 0, 0, 300, 300);
        const dragged = image("a", 280, 100, 100, 100); // 右边 380，超出 300
        const next = snapNodesIntoGroup(new Set(["a"]), [g, dragged], g);
        const moved = next.find((n) => n.id === "a")!;
        expect(moved.position.x + moved.width).toBeLessThanOrEqual(g.position.x + g.width);
        expect(moved.metadata?.groupId).toBe("g1");
    });

    test("未选中的节点不被移动", () => {
        const g = group("g1", 0, 0, 300, 300);
        const dragged = image("a", 280, 100);
        const other = image("b", 900, 900);
        const next = snapNodesIntoGroup(new Set(["a"]), [g, dragged, other], g);
        const kept = next.find((n) => n.id === "b")!;
        expect(kept.position).toEqual({ x: 900, y: 900 });
    });

    test("没有可移动节点时原样返回", () => {
        const g = group("g1", 0, 0, 300, 300);
        const nodes = [g, image("a", 0, 0)];
        expect(snapNodesIntoGroup(new Set(["missing"]), nodes, g)).toBe(nodes);
    });
});

describe("getGroupWrapRect", () => {
    test("按成员包围盒加 padding 与顶部标题栏", () => {
        const r = getGroupWrapRect([image("a", 100, 100, 50, 50), image("b", 200, 150, 50, 50)]);
        expect(r).toEqual({
            x: 100 - GROUP_WRAP_PADDING,
            y: 100 - GROUP_WRAP_TOP_PADDING,
            width: 150 + GROUP_WRAP_PADDING * 2,
            height: 100 + GROUP_WRAP_TOP_PADDING + GROUP_WRAP_PADDING,
        });
    });
});

describe("collectGroupMemberNodes", () => {
    test("选中 group 时连带其成员", () => {
        const g = group("g1", 0, 0, 400, 400);
        const m1 = image("m1", 10, 10, 50, 50, "g1");
        const m2 = image("m2", 100, 100, 50, 50, "g1");
        const outsider = image("o", 500, 500);
        const picked = collectGroupMemberNodes(new Set(["g1"]), [g, m1, m2, outsider]);
        expect(picked.map((n) => n.id).sort()).toEqual(["m1", "m2"]);
    });

    test("group 自身不计入成员", () => {
        const g = group("g1", 0, 0, 400, 400);
        const picked = collectGroupMemberNodes(new Set(["g1"]), [g]);
        expect(picked).toHaveLength(0);
    });
});

describe("canGroupSelectedNodes", () => {
    test("两个自由节点可以分组", () => {
        const nodes = [image("a", 0, 0), image("b", 200, 0)];
        expect(canGroupSelectedNodes(new Set(["a", "b"]), nodes)).toBe(true);
    });

    test("只选一个不行", () => {
        expect(canGroupSelectedNodes(new Set(["a"]), [image("a", 0, 0)])).toBe(false);
    });

    test("已在同一组内的两个节点不能再分组", () => {
        const nodes = [image("a", 0, 0, 100, 100, "g1"), image("b", 200, 0, 100, 100, "g1")];
        expect(canGroupSelectedNodes(new Set(["a", "b"]), nodes)).toBe(false);
    });

    test("来自不同组的节点可以合并", () => {
        const nodes = [image("a", 0, 0, 100, 100, "g1"), image("b", 200, 0, 100, 100, "g2")];
        expect(canGroupSelectedNodes(new Set(["a", "b"]), nodes)).toBe(true);
    });
});

describe("canUngroupSelectedNodes", () => {
    test("选中 group 可以解组", () => {
        expect(canUngroupSelectedNodes(new Set(["g1"]), [group("g1", 0, 0, 100, 100)])).toBe(true);
    });

    test("选中带 groupId 的成员也可以解组", () => {
        expect(canUngroupSelectedNodes(new Set(["a"]), [image("a", 0, 0, 100, 100, "g1")])).toBe(true);
    });

    test("选中自由节点不行", () => {
        expect(canUngroupSelectedNodes(new Set(["a"]), [image("a", 0, 0)])).toBe(false);
    });
});

describe("applyGroupSelection", () => {
    test("把选中节点写进新组，并把 group 插在第一个成员之前", () => {
        const a = image("a", 0, 0);
        const b = image("b", 300, 0);
        const g = group("new-g", 0, 0, 500, 200);
        const out = applyGroupSelection(new Set(["a", "b"]), [a, b], [conn("a", "b")], g)!;
        expect(out).not.toBeNull();
        expect(out.selectedIds).toEqual(["new-g"]);
        expect(out.nodes.map((n) => n.id)).toEqual(["new-g", "a", "b"]);
        expect(out.nodes.filter((n) => n.type !== CanvasNodeType.Group).every((n) => n.metadata?.groupId === "new-g")).toBe(true);
        expect(out.connections).toHaveLength(1);
    });

    test("不足两个成员时返回 null", () => {
        expect(applyGroupSelection(new Set(["a"]), [image("a", 0, 0)], [], group("g", 0, 0, 10, 10))).toBeNull();
    });

    test("合并已有分组时，旧 group 节点被移除，其连线一并清理", () => {
        const inner = image("a", 0, 0, 100, 100, "old-g");
        const oldGroup = group("old-g", 0, 0, 200, 200);
        const b = image("b", 300, 0);
        const out = applyGroupSelection(new Set(["old-g", "b"]), [oldGroup, inner, b], [conn("old-g", "b")], group("new-g", 0, 0, 500, 200))!;
        expect(out.nodes.some((n) => n.id === "old-g")).toBe(false);
        expect(out.connections).toHaveLength(0);
        expect(out.nodes.find((n) => n.id === "a")!.metadata?.groupId).toBe("new-g");
    });
});

describe("applyUngroupSelection", () => {
    test("解组：成员 groupId 清空，group 节点消失", () => {
        const g = group("g1", 0, 0, 400, 400);
        const m1 = image("m1", 10, 10, 50, 50, "g1");
        const out = applyUngroupSelection(new Set(["g1"]), [g, m1], [conn("g1", "m1")])!;
        expect(out.nodes.map((n) => n.id)).toEqual(["m1"]);
        expect(out.nodes[0].metadata?.groupId).toBeUndefined();
        expect(out.connections).toHaveLength(0);
        expect(out.selectedIds).toEqual(["m1"]);
    });

    test("只解组单个成员时保留 group", () => {
        const g = group("g1", 0, 0, 400, 400);
        const m1 = image("m1", 10, 10, 50, 50, "g1");
        const m2 = image("m2", 100, 10, 50, 50, "g1");
        const out = applyUngroupSelection(new Set(["m1"]), [g, m1, m2], [])!;
        expect(out.nodes.some((n) => n.id === "g1")).toBe(true);
        expect(out.nodes.find((n) => n.id === "m1")!.metadata?.groupId).toBeUndefined();
        expect(out.nodes.find((n) => n.id === "m2")!.metadata?.groupId).toBe("g1");
    });

    test("什么都没选中时返回 null", () => {
        expect(applyUngroupSelection(new Set(), [image("a", 0, 0)], [])).toBeNull();
    });
});

describe("findContainingGroupId", () => {
    test("节点中心在 group 内即返回其 id", () => {
        const g = group("g1", 0, 0, 400, 400);
        expect(findContainingGroupId(image("a", 100, 100, 50, 50), [g])).toBe("g1");
    });

    test("不在任何 group 内返回 undefined", () => {
        expect(findContainingGroupId(image("a", 900, 900), [group("g1", 0, 0, 100, 100)])).toBeUndefined();
    });

    test("不把自己算作所在组", () => {
        const g = group("g1", 0, 0, 400, 400);
        expect(findContainingGroupId(g, [g])).toBeUndefined();
    });

    test("嵌套时取上层（数组靠后）的 group", () => {
        const outer = group("outer", 0, 0, 400, 400);
        const inner = group("inner", 0, 0, 400, 400);
        expect(findContainingGroupId(image("a", 100, 100, 50, 50), [outer, inner])).toBe("inner");
    });
});

describe("getConnectionTargetAnchor", () => {
    test("source 手柄在左边中点", () => {
        const n = image("a", 10, 20, 100, 60);
        expect(getConnectionTargetAnchor(n, { handleType: "source" } as never)).toEqual({ x: 10, y: 50 });
    });

    test("target 手柄在右边中点", () => {
        const n = image("a", 10, 20, 100, 60);
        expect(getConnectionTargetAnchor(n, { handleType: "target" } as never)).toEqual({ x: 110, y: 50 });
    });
});

describe("normalizeConnection", () => {
    test("普通节点按 first→second 方向", () => {
        const a = image("a", 0, 0);
        const b = image("b", 300, 0);
        expect(normalizeConnection("a", "b", [a, b], "source")).toEqual({ fromNodeId: "a", toNodeId: "b" });
    });

    test("指向 group 的连线被拒绝", () => {
        const a = image("a", 0, 0);
        const g = group("g", 300, 0, 100, 100);
        expect(normalizeConnection("a", "g", [a, g], "source")).toBeNull();
    });

    test("两个 config 节点之间不允许连线", () => {
        const c1 = node(0, 0, 100, 100, { id: "c1", type: CanvasNodeType.Config });
        const c2 = node(300, 0, 100, 100, { id: "c2", type: CanvasNodeType.Config });
        expect(normalizeConnection("c1", "c2", [c1, c2], "source")).toBeNull();
    });

    test("config 作为第二个时方向仍为 first→config", () => {
        const a = image("a", 0, 0);
        const c = node(300, 0, 100, 100, { id: "c", type: CanvasNodeType.Config });
        expect(normalizeConnection("a", "c", [a, c], "source")).toEqual({ fromNodeId: "a", toNodeId: "c" });
    });

    test("config 作为起点且手柄是 target 时方向翻转", () => {
        const c = node(0, 0, 100, 100, { id: "c", type: CanvasNodeType.Config });
        const b = image("b", 300, 0);
        expect(normalizeConnection("c", "b", [c, b], "target")).toEqual({ fromNodeId: "b", toNodeId: "c" });
        expect(normalizeConnection("c", "b", [c, b], "source")).toEqual({ fromNodeId: "c", toNodeId: "b" });
    });

    test("自连与不存在的节点返回 null", () => {
        const a = image("a", 0, 0);
        expect(normalizeConnection("a", "a", [a], "source")).toBeNull();
        expect(normalizeConnection("a", "ghost", [a], "source")).toBeNull();
    });
});
