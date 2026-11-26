import { Platform } from 'react-native';
import { Init } from '../src/settings-storage';
import { Settings } from '../src/setting-storage';
import {
    computeFloorBounds, computeVerticalFov, darkenHexColor, ensureAndroidCompatible, hexToSrgb, joinPaths,
    normalizeImgSrc4Android, safeColor,
} from '../src/utils';
import { defaultFloorColor } from '../src/color-picker';

const mmkv = require('react-native-mmkv');

describe('Settings (MMKV)', () => {
    beforeAll(async () => {
        jest.spyOn(console, 'log').mockImplementation(() => { });
        await Init();
    });
    beforeEach(() => mmkv.__resetAll());

    test('defaults when missing; empty string counts as missing', () => {
        expect(Settings.getString('s', 'def')).toBe('def');
        Settings.set('s', '');
        expect(Settings.getString('s', 'def')).toBe('def');
        expect(Settings.getNumber('n', 7)).toBe(7);
        expect(Settings.getBoolean('b', true)).toBe(true);
    });

    test('0 and false are real values, not "missing"', () => {
        Settings.set('n', 0);
        Settings.set('b', false);
        expect(Settings.getNumber('n', 7)).toBe(0);
        expect(Settings.getBoolean('b', true)).toBe(false);
    });

    test('arrays are stored as count + one key per item, and fall back per item', () => {
        Settings.setArray('arr', ['a', 'b', 'c']);
        expect(Settings.getArray('arr', 'string', [])).toEqual(['a', 'b', 'c']);
        expect(mmkv.__store('IssieDiceStorage').get('arr')).toBe(3);

        mmkv.__store('IssieDiceStorage').delete('arr_1');
        expect(Settings.getArray('arr', 'string', ['x', 'y'])).toEqual(['a', 'y', 'c']);
        expect(Settings.getArray('missing', 'boolean', [true])).toEqual([true]);
    });

    test('a shorter array overwrites the count (old extra items are ignored)', () => {
        Settings.setArray('arr', [1, 2, 3]);
        Settings.setArray('arr', [9]);
        expect(Settings.getArray('arr', 'number', [])).toEqual([9]);
    });
});

describe('utils', () => {
    afterEach(() => { (Platform as any).OS = 'ios'; });

    test('joinPaths drops trailing slashes', () => {
        expect(joinPaths('/a/', 'b//', 'c')).toBe('/a/b/c');
    });

    test('ensureAndroidCompatible adds file:// on Android or when forced, only once', () => {
        expect(ensureAndroidCompatible('/x')).toBe('/x');
        expect(ensureAndroidCompatible('/x', true)).toBe('file:///x');
        (Platform as any).OS = 'android';
        expect(ensureAndroidCompatible('/x')).toBe('file:///x');
        expect(ensureAndroidCompatible('file:///x')).toBe('file:///x');
    });

    test('normalizeImgSrc4Android maps app files and cache to the content provider', () => {
        const files = { uri: 'file:///data/user/0/com.issiedice/files/custom-dice/a/face_0.jpg' };
        expect(normalizeImgSrc4Android(files)).toBe(files); // iOS: unchanged
        (Platform as any).OS = 'android';
        expect(normalizeImgSrc4Android(files)!.uri).toBe('content://com.issiedice.provider/custom-dice/a/face_0.jpg');
        expect(normalizeImgSrc4Android({ uri: 'file:///data/user/0/com.issiedice/cache/t.jpg' })!.uri)
            .toBe('content://com.issiedice.provider/cache_files/t.jpg');
        expect(normalizeImgSrc4Android({ uri: 'content://x' })!.uri).toBe('content://x');
        expect(normalizeImgSrc4Android(undefined)).toBeUndefined();
    });

    test('colors', () => {
        expect(hexToSrgb('#ff0000')).toEqual([1, 0, 0, 1]);
        expect(hexToSrgb('0f0')).toEqual([0, 1, 0, 1]);
        expect(darkenHexColor('#808080', 0.5)).toBe('#404040');
        expect(darkenHexColor('#fff', 1)).toBe('#ffffff');
        expect(safeColor('#abc')).toBe('#abc');
        expect(safeColor('red')).toBe(defaultFloorColor);
        expect(safeColor(undefined)).toBe(defaultFloorColor);
    });

    test('floor bounds follow the screen aspect and grow (as an AABB) when rotated', () => {
        const fov = computeVerticalFov(24, 24); // 2*atan(0.5)
        const b = computeFloorBounds({ width: 200, height: 100 }, 10, fov, 0);
        expect(b.top).toBeCloseTo(5);
        expect(b.right).toBeCloseTo(10);
        expect(b.left).toBeCloseTo(-b.right);

        const r = computeFloorBounds({ width: 200, height: 100 }, 10, fov, Math.PI / 2);
        expect(r.right).toBeCloseTo(5);
        expect(r.top).toBeCloseTo(10);
        const diag = computeFloorBounds({ width: 200, height: 100 }, 10, fov, Math.PI / 4);
        expect(diag.right).toBeGreaterThan(b.right * 0.99);
    });
});
