import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import {
  defaultFloatBounds,
  floatContentSize,
  floatOuterSize,
  restoreFloatBounds,
  snapFloatBounds,
} from './float-window.mjs';

const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };

describe('桌面浮窗布局与设置', () => {
  it('内容尺寸严格对应标准态和迷你态', () => {
    assert.deepEqual(floatContentSize(false), { width: 320, height: 112 });
    assert.deepEqual(floatContentSize(true), { width: 216, height: 48 });
    assert.deepEqual(floatOuterSize(false), { width: 344, height: 136 });
  });

  it('默认位置在主屏幕右下角', () => {
    assert.deepEqual(defaultFloatBounds(primary.workArea), { x: 1564, y: 892, width: 344, height: 136 });
  });

  it('保留有效位置并在显示器变更后回到主屏幕', () => {
    const valid = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 344, height: 136 } }, [primary]);
    assert.deepEqual(valid, { x: 100, y: 80, width: 344, height: 136 });
    const invalid = restoreFloatBounds({ displayId: 2, bounds: { x: 2400, y: 80, width: 344, height: 136 } }, [primary]);
    assert.deepEqual(invalid, defaultFloatBounds(primary.workArea));
  });

  it('折叠后重新校验尺寸，靠近边缘时保留 16px 间距', () => {
    const mini = restoreFloatBounds({ displayId: 1, bounds: { x: 100, y: 80, width: 344, height: 136 } }, [primary], true);
    assert.deepEqual(mini, { x: 100, y: 80, width: 240, height: 72 });
    assert.deepEqual(snapFloatBounds({ ...mini, x: 20, y: 940 }, primary.workArea), { ...mini, x: 4, y: 964 });
  });
});
