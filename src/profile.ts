import * as RNFS from '@dr.pogodin/react-native-fs';
import * as path from 'path';
import { Settings } from './setting-storage';
import { Platform, Settings as RNSettings } from 'react-native'
import { ensureAndroidCompatible } from './utils';
import { DefaultProfileName, fTranslate, translate } from './lang';
import { NativeModules } from 'react-native';
import { Dice, EmptyDice, EmptyProfile, FaceInfo, List, Profile, Templates, templatesList } from './models';
import { AlreadyExists, Folders, getCacheBusterSuffix, InvalidFileName, loadFile, loadJSON, saveJSON, writeFileWithCacheBuster } from './disk';
import { SettingsKeys } from './settings-storage';

type NoName = "";

export async function migrateV1(): Promise<string[]> {
    const migratedDice = [];
    // iOD only - migration from v1
    if (Platform.OS == "ios") {
        const shouldMigrate = RNSettings.get("MigrateV1");
        if (shouldMigrate != false) {
            console.log("Migrating old dice templates", shouldMigrate)
            const { TemplateMigrator } = NativeModules;

            const customDice = await TemplateMigrator.migrateCustomTemplates();

            for (const customDie of customDice) {
                const migratedDieName = await getNextDieName("MigratedDieName");
                const diePath = getCustomTypePath(migratedDieName);
                await RNFS.mkdir(ensureAndroidCompatible(diePath));
                migratedDice.push(migratedDieName);

                for (let i = 1; i <= 6; ++i) {
                    const base64Image = customDie["iPic" + i];
                    if (base64Image && base64Image.length > 0) {
                        // save a jpg file
                        const faceName = `face_${i - 1}${getCacheBusterSuffix()}.jpg`
                        const filePath = path.join(diePath, faceName);
                        await writeFileWithCacheBuster(filePath, base64Image, 'base64');
                    }
                }
            }
            console.log("Done migrating old dice templates", customDice.length);
            if (customDice.length == 0) {
                RNSettings.set({ "MigrateV1": false });
            }
        }
    }
    return migratedDice;
}

export function profileFilePath(name: string) {
    return path.join(RNFS.DocumentDirectoryPath, Folders.Profiles, `${name}.json`);
}

export async function saveProfileFile(name: string, profile: Profile, overwrite = false) {
    if (!isValidFilename(name)) throw new InvalidFileName(name);
    const profilePath = profileFilePath(name);
    if (!overwrite) {
        if (await RNFS.exists(ensureAndroidCompatible(profilePath))) {
            throw new AlreadyExists(name);
        }
    }

    const profileClean = {
        ...profile,
        dice: profile.dice.map(d => ({ template: d.template, active: d.active })),
        spinnerDie: { template: profile.spinnerDie?.template ?? EmptyProfile.spinnerDie.template, active: true },
    }
    await saveJSON(profilePath, profileClean);
}

export async function loadProfileFile(name: string): Promise<Profile> {
    if (!name) return EmptyProfile;
    return loadJSON<Profile>(profileFilePath(name), EmptyProfile);
}


export async function renameProfileFile(previousName: string, newName: string, overwrite = false) {
    const prevPath = profileFilePath(previousName);
    const newPath = profileFilePath(newName)
    if (!overwrite && await RNFS.exists(ensureAndroidCompatible(newPath))) {
        throw new AlreadyExists(newName);
    }

    // only rename if file existed
    if (await RNFS.exists(ensureAndroidCompatible(prevPath))) {
        await RNFS.moveFile(ensureAndroidCompatible(prevPath), ensureAndroidCompatible(newPath));
    }
}

export async function deleteProfileFile(name: string) {
    const profilePath = profileFilePath(name);
    return RNFS.unlink(ensureAndroidCompatible(profilePath));
}

export async function verifyProfileNameFree(name: string) {
    const profilePath = profileFilePath(name);
    console.log("verifyProfileNameFree", name)
    if (await RNFS.exists(ensureAndroidCompatible(profilePath))) {
        throw new AlreadyExists(name);
    }
    console.log("verifyProfileNameFree OK")
}

export async function LoadProfileFileIntoSettings(name: string | NoName) {
    // First saves current (if named)
    const currName = Settings.getString(SettingsKeys.CurrentProfileName, "");
    if (currName.length) {
        console.log("Save profile", currName);
        const currentProfile = await getCurrentProfile();
        await saveProfileFile(currName, currentProfile, true);
    }

    if (name == "") {
        // create new profile
        await clearProfileInSettings();
        // this happens Once in the lifetime of app:
        Settings.set(SettingsKeys.CurrentProfileName, translate("DefaultProfileName"));
        return;
    }

    const p: Profile = await loadProfileFile(name);
    return loadProfileIntoSettings(p, name);
}


export async function clearProfileInSettings() {
    loadProfileIntoSettings(EmptyProfile, "");
}


async function loadProfileIntoSettings(p: Profile, name: string) {
    const diceTemplateType = [];
    const diceActive = [];

    for (let i = 0; i < 4; i++) {
        if (p.dice.length > i) {
            const dice = p.dice[i];
            diceTemplateType.push(dice.template);
            diceActive.push(dice.active);
        } else {
            diceTemplateType.push(Templates.Numbers);
            diceActive.push(true);
        }
    }
    Settings.set(SettingsKeys.CurrentProfileName, name);
    Settings.set(SettingsKeys.DiceCount, p.dice.length);
    Settings.set(SettingsKeys.DiceSize, p.size);
    Settings.set(SettingsKeys.RecoveryTime, p.recoveryTime);
    Settings.set(SettingsKeys.TableColor, p.tableColor);
    Settings.set(SettingsKeys.SoundEnabled, p.soundEnabled);
    Settings.set(SettingsKeys.Spinner, p.spinner ?? false);
    Settings.set(SettingsKeys.SpinnerTemplate, p.spinnerDie?.template ?? EmptyProfile.spinnerDie.template);
    Settings.set(SettingsKeys.SpinnerMusic, p.spinnerMusic ?? EmptyProfile.spinnerMusic);
    Settings.set(SettingsKeys.SpinnerColor, p.spinnerColor ?? EmptyProfile.spinnerColor);
    Settings.set(SettingsKeys.SpinnerHandleColor, p.spinnerHandleColor ?? EmptyProfile.spinnerHandleColor);

    Settings.setArray(SettingsKeys.DiceTemplates, diceTemplateType);
    Settings.setArray(SettingsKeys.DiceActive, diceActive);
}

export async function getCurrentProfile(): Promise<Profile> {
    const currName = Settings.getString(SettingsKeys.CurrentProfileName, "");

    if (currName == "") {
        // initialization of DefaultProfile
        await clearProfileInSettings();
        Settings.set(SettingsKeys.CurrentProfileName, DefaultProfileName);
        await saveProfileFile(DefaultProfileName, EmptyProfile, true)
        await loadProfileIntoSettings(EmptyProfile, DefaultProfileName);
    }

    const numOfDice = 4 // Settings.getNumber(SettingsKeys.DiceCount, 1);
    const diceTemplateType = Settings.getArray<string>(SettingsKeys.DiceTemplates, "string", [Templates.Numbers, Templates.Numbers, Templates.Numbers, Templates.Numbers]);
    const diceActive = Settings.getArray<boolean>(SettingsKeys.DiceActive, "boolean", [true, true, true, true]);
    const size = Settings.getNumber(SettingsKeys.DiceSize, 2);
    const recoveryTime = Settings.getNumber(SettingsKeys.RecoveryTime, EmptyProfile.recoveryTime);
    const tableColor = Settings.getString(SettingsKeys.TableColor, EmptyProfile.tableColor);
    const soundEnabled = Settings.getBoolean(SettingsKeys.SoundEnabled, true);
    const spinner = Settings.getBoolean(SettingsKeys.Spinner, false);
    const spinnerTemplate = Settings.getString(SettingsKeys.SpinnerTemplate, EmptyProfile.spinnerDie.template);
    const spinnerMusic = Settings.getBoolean(SettingsKeys.SpinnerMusic, EmptyProfile.spinnerMusic);
    const spinnerColor = Settings.getString(SettingsKeys.SpinnerColor, EmptyProfile.spinnerColor);
    const spinnerHandleColor = Settings.getString(SettingsKeys.SpinnerHandleColor, EmptyProfile.spinnerHandleColor);

    const dice = [] as Dice[];

    for (let i = 0; i < numOfDice; i++) {
        let faces: FaceInfo[] = []
        if (diceTemplateType.length > i && !diceTemplateType[i].startsWith(Templates.prefix)) {
            try {
                faces = await loadFaceImages(diceTemplateType[i]);
            } catch (e) {
                console.log("Error loading faces", e);
                dice.push(EmptyDice)
                continue;
            }
        }
        const template = diceTemplateType.length > i && diceTemplateType[i] ? diceTemplateType[i] as Templates : EmptyDice.template;
        dice.push({
            template,
            active: diceActive.length > i && diceActive[i] != undefined ? diceActive[i] : true,
            faces,
            texture: await readTexture(template)
        });
    }

    let spinnerDie: Dice = { template: spinnerTemplate as Templates, active: true };
    try {
        spinnerDie = {
            ...spinnerDie,
            faces: spinnerTemplate.startsWith(Templates.prefix) ? [] : await loadFaceImages(spinnerTemplate),
            texture: await readTexture(spinnerTemplate),
        };
    } catch (e) {
        console.log("Error loading spinner faces", e);
        spinnerDie = { ...EmptyProfile.spinnerDie, faces: [], texture: "" };
    }

    console.log("readCurrentProfile", dice)

    return {
        dice,
        size,
        recoveryTime,
        tableColor,
        soundEnabled,
        spinner,
        spinnerDie,
        spinnerMusic,
        spinnerColor,
        spinnerHandleColor,
    };
}

export function getCustomTypePath(name: string): string {
    return `${RNFS.DocumentDirectoryPath}/${Folders.CustomDice}/${name}`;
}

// a marker file in a custom die's folder, for dice created as a spinner (4 faces): they are only offered for the spinner
const SpinnerMarkerFile = "spinner.json";

export function getSpinnerMarkerPath(name: string): string {
    return `${getCustomTypePath(name)}/${SpinnerMarkerFile}`;
}

export async function isCustomSpinner(name: string): Promise<boolean> {
    return RNFS.exists(ensureAndroidCompatible(getSpinnerMarkerPath(name)));
}

export async function markAsSpinner(name: string) {
    await RNFS.writeFile(ensureAndroidCompatible(getSpinnerMarkerPath(name)), JSON.stringify({ spinner: true }));
}

export function getProfilePath(name: string): string {
    return `${RNFS.DocumentDirectoryPath}/${Folders.Profiles}/${name}`;
}

export async function listProfiles(): Promise<List[]> {
    return RNFS.readDir(ensureAndroidCompatible(`${RNFS.DocumentDirectoryPath}/${Folders.Profiles}`)).then(async (files) => {
        const list: List[] = [];
        const currentName = Settings.getString(SettingsKeys.CurrentProfileName, "");
        for (const file of files) {
            if (file.name.endsWith(".json")) {
                const name = file.name.substring(0, file.name.length - 5);
                // the current profile's live state is in the settings (its file is saved when switching)
                const spinner = name == currentName ?
                    Settings.getBoolean(SettingsKeys.Spinner, false) :
                    (await loadJSON<Profile>(profileFilePath(name), EmptyProfile)).spinner ?? false;
                list.push({
                    key: name,
                    name: name == DefaultProfileName ? translate(DefaultProfileName) : name,
                    spinner,
                })
            }
        }
        list.sort((a, b) => a.key == DefaultProfileName ? -1 : b.key == DefaultProfileName ? 1 : a.name.localeCompare(b.name));
        return list;
    }).catch((e) => {
        console.log("Fail browsing profiles", e);
        return [];
    });
}

export async function listCustomDice(ommitFaces = false): Promise<List[]> {
    return RNFS.readDir(ensureAndroidCompatible(`${RNFS.DocumentDirectoryPath}/${Folders.CustomDice}`)).then(async (folders) => {
        const list: List[] = [];
        for (const folder of folders) {
            const spinner = await isCustomSpinner(folder.name);
            list.push({
                key: folder.name,
                name: folder.name,
                faces: ommitFaces ? [] : await loadFaceImages(folder.name),
                image: {uri:await readTexture(folder.name)},
                spinnerOnly: spinner,
                // custom dice (6 faces) are not offered for the spinner
                diceOnly: !spinner,
            })
        }
        return list;
    }).catch((e) => {
        console.log("Fail browsing custom dices", e);
        return [];
    });
}

export async function loadFaceImages(name: string): Promise<FaceInfo[]> {
    const customDicePath = getCustomTypePath(name);

    const files = await RNFS.readDir(ensureAndroidCompatible(customDicePath));
    const list: FaceInfo[] = [{}, {}, {}, {}, {}, {}];
    for (const elem of files) {
        if (elem.name.startsWith("face")) {
            const index = parseInt(elem.name.substring(5, 6));
            if (elem.path.endsWith(".json")) {
                // is a text
                const textInfo = JSON.parse(await loadFile(elem.path));
                list[index].text = textInfo;
                list[index].backgroundColor = textInfo.backgroundColor;
                list[index].infoUri = elem.path;
            } else if (elem.path.endsWith(".jpg")) {
                // a jpg:
                list[index].backgroundUri = elem.path;
            } else if (elem.path.endsWith("mp4")) {
                list[index].audioUri = elem.path;
            }
        }
    }

    return list;
}

export async function readTexture(name: string): Promise<string> {
    if (name.startsWith(Templates.prefix)) {
        return "";
    }
    const customDicePath = getCustomTypePath(name);
    const files = await RNFS.readDir(ensureAndroidCompatible(customDicePath));
    for (const elem of files) {
        if (elem.name.startsWith("texture$$") && elem.name.endsWith(".jpg")) {
            return "file://" + elem.path;
        }
    }
    return "";
}


export async function ListElements(folder: Folders): Promise<List[]> {
    if (folder == Folders.DiceTemplates) {
        const customDice = await listCustomDice();
        customDice.sort((a, b) => a.name.localeCompare(b.name));

        return [...templatesList, ...customDice];
    } else if (folder == Folders.Profiles) {
        return listProfiles();
    }
    return [];
}

export function isValidFilename(filename: string): boolean {
    const invalidCharsRegex = /[<>:"/\\|?*\x00-\x1F]/;

    if (invalidCharsRegex.test(filename)) {
        return false;
    }
   
    return true;
}

export function existsFolder(name: string): Promise<boolean> {
    return RNFS.exists(ensureAndroidCompatible(`${RNFS.DocumentDirectoryPath}/${name}`));
}

export async function renameDiceFolder(currName: string, newName: string) {
    const srcPath = getCustomTypePath(currName);
    const destPath = getCustomTypePath(newName);
    if (await RNFS.exists(ensureAndroidCompatible(srcPath))) {
        await RNFS.moveFile(ensureAndroidCompatible(srcPath), ensureAndroidCompatible(destPath));
    } else {
        await RNFS.mkdir(ensureAndroidCompatible(destPath));
    }

    // change saved settings and profiles including old dice name
    const diceTemplateTypes = Settings.getArray<string>(SettingsKeys.DiceTemplates, "string", [Templates.Numbers, Templates.Numbers, Templates.Numbers, Templates.Numbers]);
    const newList = diceTemplateTypes.map(template => template == currName ? newName : template);
    Settings.setArray(SettingsKeys.DiceTemplates, newList);
    if (Settings.getString(SettingsKeys.SpinnerTemplate, "") == currName) {
        Settings.set(SettingsKeys.SpinnerTemplate, newName);
    }

    // Check all profile and change dice name if includes the old dice name
    const allProfiles = await listProfiles();
    for (const profileListItem of allProfiles) {
        const profile = await loadProfileFile(profileListItem.key);
        let modified = false;
        for (const die of profile.dice) {
            if (die.template == currName) {
                modified = true;
                die.template = newName as Templates;
            }
        }
        if (profile.spinnerDie?.template == currName) {
            modified = true;
            profile.spinnerDie.template = newName as Templates;
        }
        if (modified) {
            //overwrite Profile after being modified
            saveProfileFile(profileListItem.key, profile, true)
        }
    }
}

export async function deleteDice(name: string) {
    const srcPath = getCustomTypePath(name);
    await RNFS.unlink(ensureAndroidCompatible(srcPath));

    // Check all profile with the deleted die and change die to a default (dots)
    const allProfiles = await listProfiles();
    for (const profileListItem of allProfiles) {
        const profile = await loadProfileFile(profileListItem.key);

        let modified = false;
        for (const die of profile.dice) {
            if (die.template == name) {
                modified = true;
                die.template = Templates.Dots;
            }
        }
        if (profile.spinnerDie?.template == name) {
            modified = true;
            profile.spinnerDie.template = EmptyProfile.spinnerDie.template;
        }
        if (modified) {
            //overwrite Profile after being modified
            saveProfileFile(profileListItem.key, profile, true)
        }
    }

    // check current profile:
    const diceTemplateType = Settings.getArray<string>(SettingsKeys.DiceTemplates, "string", [Templates.Numbers, Templates.Numbers, Templates.Numbers, Templates.Numbers]);
    let modified = false;
    for (let i = 0; i < diceTemplateType.length; i++) {
        if (diceTemplateType[i] == name) {
            diceTemplateType[i] = EmptyDice.template;
            modified = true;
        }
    }
    if (modified) {
        Settings.setArray(SettingsKeys.DiceTemplates, diceTemplateType);
    }
    if (Settings.getString(SettingsKeys.SpinnerTemplate, "") == name) {
        Settings.set(SettingsKeys.SpinnerTemplate, EmptyProfile.spinnerDie.template);
    }
}






export async function getNextDieName(transKey: string): Promise<string> {
    let counter = 1;
    let newCubeName = fTranslate(transKey, counter);

    let exists = false;
    do {
        const diePath = getCustomTypePath(newCubeName);
        exists = await RNFS.exists(ensureAndroidCompatible(diePath));
        if (exists) {
            counter++;
            newCubeName = fTranslate(transKey, counter);
        }
    } while (exists);

    return newCubeName;
}