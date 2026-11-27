/**
 * Profiles and custom dice on disk + the current profile in MMKV settings.
 * File system and MMKV are in-memory fakes (test-utils/jest.setup.js).
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import { Init, SettingsKeys } from '../src/settings-storage';
import { Settings } from '../src/setting-storage';
import {
    deleteDice, getCurrentProfile, getCustomTypePath, getNextDieName, isValidFilename, listProfiles,
    LoadProfileFileIntoSettings, loadFaceImages, loadProfileFile, readTexture, renameDiceFolder,
    renameProfileFile, saveProfileFile, verifyProfileNameFree,
} from '../src/profile';
import { EmptyProfile, Profile, Templates } from '../src/models';
import { AlreadyExists, InvalidFileName, writeFileWithCacheBuster } from '../src/disk';
import { DefaultProfileName } from '../src/lang';

const fs: any = RNFS;
const mmkv = require('react-native-mmkv');

const profile = (over: Partial<Profile> = {}): Profile => ({
    ...EmptyProfile,
    dice: [{ template: Templates.Numbers, active: true }, { template: Templates.Colors, active: false }],
    ...over,
});
const flush = () => new Promise(r => setTimeout(r, 0));

beforeEach(async () => {
    fs.__reset();
    mmkv.__resetAll();
    jest.spyOn(console, 'log').mockImplementation(() => { });
    await Init();
});

describe('profile files', () => {
    test('save + load round trip keeps only template/active of each die', async () => {
        const p = profile({ size: 3, tableColor: '#123456' });
        (p.dice[0] as any).faces = [{ backgroundUri: '/x.jpg' }];
        await saveProfileFile('class A', p);

        const saved = JSON.parse(fs.__read('/docs/profiles/class A.json'));
        expect(saved.dice[0]).toEqual({ template: Templates.Numbers, active: true });
        expect(await loadProfileFile('class A')).toMatchObject({ size: 3, tableColor: '#123456' });
    });

    test('refuses invalid names and does not overwrite unless asked', async () => {
        await expect(saveProfileFile('a/b', profile())).rejects.toBeInstanceOf(InvalidFileName);
        await saveProfileFile('p', profile({ size: 1 }));
        await expect(saveProfileFile('p', profile({ size: 2 }))).rejects.toBeInstanceOf(AlreadyExists);
        await saveProfileFile('p', profile({ size: 2 }), true);
        expect((await loadProfileFile('p')).size).toBe(2);
        await expect(verifyProfileNameFree('p')).rejects.toBeInstanceOf(AlreadyExists);
    });

    test('a missing or corrupt profile loads as the empty profile', async () => {
        expect(await loadProfileFile('nope')).toBe(EmptyProfile);
        fs.__put('/docs/profiles/bad.json', '{not json');
        expect(await loadProfileFile('bad')).toBe(EmptyProfile);
        expect(await loadProfileFile('')).toBe(EmptyProfile);
    });

    test('rename moves the file and protects an existing target', async () => {
        await saveProfileFile('old', profile());
        await saveProfileFile('taken', profile());
        await expect(renameProfileFile('old', 'taken')).rejects.toBeInstanceOf(AlreadyExists);
        await renameProfileFile('old', 'new');
        expect(fs.__read('/docs/profiles/old.json')).toBeUndefined();
        expect(fs.__read('/docs/profiles/new.json')).toBeDefined();
    });

    test('listProfiles puts the default profile first, then by name', async () => {
        for (const n of ['zeta', DefaultProfileName, 'alpha']) await saveProfileFile(n, profile());
        fs.__put('/docs/profiles/notes.txt', '');
        const list = await listProfiles();
        expect(list.map(l => l.key)).toEqual([DefaultProfileName, 'alpha', 'zeta']);
        expect(list[0].name).toBe('Default Profile');
    });

    test.each([['ok name', true], ['עברית 1', true], ['a:b', false], ['what?', false], ['x*', false], ['a\\b', false]])(
        'isValidFilename(%p) = %p', (name, ok) => expect(isValidFilename(name)).toBe(ok));
});

describe('current profile in settings', () => {
    test('first run creates and saves the default profile', async () => {
        const p = await getCurrentProfile();
        expect(Settings.getString(SettingsKeys.CurrentProfileName, '')).toBe(DefaultProfileName);
        expect(fs.__read(`/docs/profiles/${DefaultProfileName}.json`)).toBeDefined();
        expect(p.dice).toHaveLength(4);
        expect(p.dice.map(d => d.active)).toEqual([true, false, false, false]);
        expect(p.spinnerDie.template).toBe(Templates.Hanukkah);
    });

    test('switching profiles saves the current one first, then loads the other', async () => {
        await getCurrentProfile(); // default profile is current
        Settings.set(SettingsKeys.DiceSize, 4); // user changes a setting
        await saveProfileFile('other', profile({ size: 1, recoveryTime: 7, spinner: true }));

        await LoadProfileFileIntoSettings('other');
        expect(JSON.parse(fs.__read(`/docs/profiles/${DefaultProfileName}.json`)).size).toBe(4);

        const p = await getCurrentProfile();
        expect(Settings.getString(SettingsKeys.CurrentProfileName, '')).toBe('other');
        expect(p).toMatchObject({ size: 1, recoveryTime: 7, spinner: true });
        expect(p.dice.slice(0, 2).map(d => [d.template, d.active])).toEqual([[Templates.Numbers, true], [Templates.Colors, false]]);
        // dice the profile does not define are filled with active "numbers"
        expect(p.dice[3]).toMatchObject({ template: Templates.Numbers, active: true });
    });

    test('a custom die whose folder is gone falls back to an empty die', async () => {
        await saveProfileFile('p', profile({ dice: [{ template: 'gone' as Templates, active: true }] }));
        await LoadProfileFileIntoSettings('p');
        const p = await getCurrentProfile();
        expect(p.dice[0]).toMatchObject({ template: Templates.Dots, active: false });
    });
});

describe('custom dice', () => {
    const addDie = (name: string, files: string[]) => files.forEach(f => fs.__put(`${getCustomTypePath(name)}/${f}`, f.endsWith('.json') ? '{"text":"hi","backgroundColor":"#fff"}' : 'bin'));

    test('loadFaceImages maps face files to the six faces; readTexture finds the texture', async () => {
        addDie('mine', ['face_0$$12.jpg', 'face_1.json', 'face_1.mp4', 'face_5$$9.jpg', 'texture$$3.jpg']);
        const faces = await loadFaceImages('mine');
        expect(faces).toHaveLength(6);
        expect(faces[0].backgroundUri).toMatch(/face_0\$\$12\.jpg$/);
        expect(faces[1]).toMatchObject({ backgroundColor: '#fff', text: { text: 'hi' } });
        expect(faces[1].audioUri).toMatch(/face_1\.mp4$/);
        expect(faces[2]).toEqual({});
        expect(await readTexture('mine')).toMatch(/^file:\/\/.*texture\$\$3\.jpg$/);
        expect(await readTexture(Templates.Dots)).toBe('');
    });

    test('getNextDieName skips names already used', async () => {
        addDie('Die 1', ['face_0.jpg']);
        addDie('Die 2', ['face_0.jpg']);
        expect(await getNextDieName('NewDieName')).toBe('Die 3');
    });

    test('renaming a die updates settings and every saved profile that uses it', async () => {
        addDie('old', ['face_0.jpg']);
        await saveProfileFile('p1', profile({ dice: [{ template: 'old' as Templates, active: true }], spinnerDie: { template: 'old' as Templates, active: true } }));
        await saveProfileFile('p2', profile());
        Settings.setArray(SettingsKeys.DiceTemplates, ['old', Templates.Dots]);

        await renameDiceFolder('old', 'new');
        await flush();

        expect(fs.__read(`${getCustomTypePath('new')}/face_0.jpg`)).toBe('bin');
        expect(Settings.getArray(SettingsKeys.DiceTemplates, 'string', [])).toEqual(['new', Templates.Dots]);
        const p1 = JSON.parse(fs.__read('/docs/profiles/p1.json'));
        expect(p1.dice[0].template).toBe('new');
        expect(p1.spinnerDie.template).toBe('new');
    });

    test('deleting a die resets it to dots in profiles and in the current settings', async () => {
        addDie('bye', ['face_0.jpg']);
        await saveProfileFile('p1', profile({ dice: [{ template: 'bye' as Templates, active: true }] }));
        Settings.setArray(SettingsKeys.DiceTemplates, [Templates.Numbers, 'bye']);
        Settings.set(SettingsKeys.SpinnerTemplate, 'bye');

        await deleteDice('bye');
        await flush();

        expect(await fs.exists(getCustomTypePath('bye'))).toBe(false);
        expect(JSON.parse(fs.__read('/docs/profiles/p1.json')).dice[0].template).toBe(Templates.Dots);
        expect(Settings.getArray(SettingsKeys.DiceTemplates, 'string', [])).toEqual([Templates.Numbers, Templates.Dots]);
        expect(Settings.getString(SettingsKeys.SpinnerTemplate, '')).toBe(Templates.Hanukkah);
    });

    test('writeFileWithCacheBuster replaces older versions of the same face', async () => {
        const dir = getCustomTypePath('d');
        fs.__put(`${dir}/face_0$$111.jpg`, 'old');
        fs.__put(`${dir}/face_1$$222.jpg`, 'keep');
        await writeFileWithCacheBuster(`${dir}/face_0$$333.jpg`, 'new');
        const names = (await fs.readDir(dir)).map((f: any) => f.name).sort();
        expect(names).toEqual(['face_0$$333.jpg', 'face_1$$222.jpg']);
    });
});
