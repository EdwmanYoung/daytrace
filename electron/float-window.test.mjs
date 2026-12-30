import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  defaultFloatBounds,
  floatContentSize,
  restoreFloatBounds,
  snapFloatBounds,
} from './float-window.mjs';

const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };

describe('桌面浮窗布局与设置', () => {
  it('浮窗始终使用完整尺寸', () => {
    assert.deepEqual(floatContentSize(), { width: 336, height: 140 });
  });

  it('默认位置在主屏幕右下角', () => {
    assert.deepEqual(defaultFloatBounds(primary.workArea), { x: 1560, y: 876, width: 336, height: 140 });
  });

  it('保留有效位置并在显示器变更后回到主屏幕', () => {
    const valid = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 336, height: 140 } }, [primary]);
    assert.deepEqual(valid, { x: 100, y: 80, width: 336, height: 140 });
    const invalid = restoreFloatBounds({ displayId: 2, bounds: { x: 2400, y: 80, width: 336, height: 140 } }, [primary]);
    assert.deepEqual(invalid, defaultFloatBounds(primary.workArea));
  });

  it('旧版阴影和迷你条位置都迁移为完整浮窗', () => {
    const expanded = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 344, height: 136 } }, [primary]);
    assert.deepEqual(expanded, { x: 112, y: 92, width: 336, height: 140 });
    const collapsed = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 240, height: 72 } }, [primary]);
    assert.deepEqual(collapsed, { x: 112, y: 92, width: 336, height: 140 });
  });

  it('旧迷你条尺寸升级后重新校验，靠近边缘时保留 16px 间距', () => {
    const restored = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 216, height: 48 } }, [primary]);
    assert.deepEqual(restored, { x: 100, y: 80, width: 336, height: 140 });
    assert.deepEqual(snapFloatBounds({ ...restored, x: 20, y: 876 }, primary.workArea), { ...restored, x: 16, y: 884 });
  });
});
