import { ComponentRef, Fragment, useEffect, useRef, useState } from "react";
import { ListElements } from "./profile";
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View, ViewStyle } from "react-native";
import { DefaultProfileName, isRTL, translate } from "./lang";
import { FadeInView, IconButton, MyIcon } from "./components";
import { DicePreview } from "./edit-dice";
import { RadioButton } from "./radio-button";
import { List, Templates, templatesList } from "./models";
import { Folders } from "./disk";
import { colors, gStyles, menuActionIcon } from "./common-style";
import { IsoCubePreview } from "./iso-cube-preview";
import { SpinnerPreview } from "./spinner-preview";



interface ButtonInfo {
    name?: string;
    icon?: string;
    type?: "MDI" | "Ionicon";
}

interface ProfilePickerProps {
    open: boolean;
    currentProfile: string;
    loadButton: ButtonInfo;
    editButton?: ButtonInfo;
    exportButton?: ButtonInfo;
    height: number | string;
    onClose: () => void;
    onSelect: (item: string) => void;
    exclude?: string | Templates;
    folder: Folders
    onDelete?: (name: string, afterDelete: () => void) => void;
    onEdit?: (name: string, afterSave: () => void) => void;
    onCreate?: (spinner: boolean) => void;
    onExport?: (name: string) => void;
    isNarrow?: boolean;
}

const NumbersImage = templatesList.find(t => t.key == Templates.Numbers)!.image;
const HanukkahImage = templatesList.find(t => t.key == Templates.Hanukkah)!.image;

/** a profile's type: a die or a spinner */
export function ProfileTypeIcon({ spinner, size }: { spinner: boolean, size: number }) {
    if (spinner) return <SpinnerPreview size={size} facesInfo={HanukkahImage} />;
    return Platform.OS === 'android' ? <IsoCubePreview size={size} facesInfo={NumbersImage} /> : <DicePreview size={size} facesInfo={NumbersImage} />;
}

/** "+ New" with a dropdown: a dice profile or a spinner profile (the type is chosen once, when creating) */
export function NewProfileMenu({ onCreate }: { onCreate: (spinner: boolean) => void }) {
    const anchor = useRef<ComponentRef<typeof View>>(null);
    const [menuPos, setMenuPos] = useState<{ x: number, y: number, w: number } | undefined>();
    const { width: windowWidth } = useWindowDimensions();
    const rtl = isRTL();

    const open = () => anchor.current?.measureInWindow((x, y, w, h) => setMenuPos({ x, y: y + h + 4, w }));
    const choose = (spinner: boolean) => {
        setMenuPos(undefined);
        onCreate(spinner);
    };

    return <View ref={anchor} collapsable={false} testID="new-profile-btn">
        <IconButton icon={{ name: "plus", color: colors.titleBlue, size: 25 }} text={translate("NewProfile")} onPress={open} />
        <Modal visible={!!menuPos} transparent animationType="fade" onRequestClose={() => setMenuPos(undefined)}
            supportedOrientations={["portrait", "portrait-upside-down", "landscape", "landscape-left", "landscape-right"]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenuPos(undefined)}>
                {menuPos && <View style={[styles.menu, { top: menuPos.y, direction: rtl ? "rtl" : "ltr" },
                    // aligned with the button's end edge (the button sits at the end side)
                    rtl ? { left: menuPos.x } : { right: windowWidth - menuPos.x - menuPos.w }]}>
                    {[false, true].map((spinner, i) => (
                        <TouchableOpacity key={String(spinner)} style={[styles.menuItem, i > 0 && styles.menuItemSeparator]}
                            onPress={() => choose(spinner)}
                            testID={spinner ? "create-spinner-profile" : "create-dice-profile"}>
                            <ProfileTypeIcon spinner={spinner} size={40} />
                            <Text allowFontScaling={false} style={styles.menuItemText}>
                                {translate(spinner ? "NewSpinnerProfile" : "NewDiceProfile")}</Text>
                        </TouchableOpacity>
                    ))}
                </View>}
            </Pressable>
        </Modal>
    </View>
}

export function ProfilePicker({ open, height, onClose, onSelect, exclude, folder, onDelete, onEdit, onCreate,
    isNarrow,
    currentProfile,
    onExport }: ProfilePickerProps) {
    const [list, setList] = useState<List[]>([]);
    const [revision, setRevision] = useState<number>(0);

    useEffect(() => {
        if (open) {
            ListElements(folder).then(list => {
                setList(list.filter(l => !exclude || l.key != exclude));
            })
        }
    }, [open, exclude, revision]);

    return <FadeInView height={open ? height : 0} style={[gStyles.pickerView]} onClose={onClose}>
        <View style={[gStyles.pickerTitleHost, { direction: isRTL() ? "rtl" : "ltr" }]}>
            <Text allowFontScaling={false} style={gStyles.pickerTitleText} >{
                translate("SelectProfileTitle")
            }</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                {onCreate && <NewProfileMenu onCreate={onCreate} />}
                <MyIcon info={{name:"close", size:45}} onPress={onClose} />
            </View>
        </View>

        <View style={gStyles.horizontalSeperator} />

        {!list || list.length == 0 ?
            <Text allowFontScaling={false} style={{ fontSize: 25, margin: 25 }}>{translate("NoItemsFound")}</Text> :
            <ScrollView style={[styles.listScroll, { direction: isRTL() ? "rtl" : "ltr" }]}>
                {list.map(item => (
                    <View key={item.key} style={styles.itemHost}>
                        <View style={[styles.itemRow, isRTL() ? { flexDirection: "row" } : { flexDirection: "row" }]}>
                            <Pressable style={{ flex: 1, flexDirection: "row" }} onPress={() => onSelect(item.key)}>
                                <RadioButton selected={currentProfile == item.key} />
                                <View style={[styles.listItem, { alignItems: "center" }, isRTL() ? { direction: "rtl" } : {}]} key={item.key} >
                                    <ProfileTypeIcon spinner={!!item.spinner} size={35} />
                                    <Text
                                        allowFontScaling={false}
                                        numberOfLines={1}
                                        ellipsizeMode="tail"
                                        style={{
                                            textAlign: (isRTL() ? "right" : "left"),
                                            fontSize: 28, paddingLeft: 10, paddingRight: 10,
                                            paddingTop: 10, paddingBottom: 10,
                                        }}>{item.name}</Text>
                                </View>
                            </Pressable>
                            {item.key !== DefaultProfileName &&
                                <View style={{ flexDirection: "row-reverse", width: isNarrow ? "25%" : "40%" }}>
                                    {onDelete && !item.readOnly && <IconButton icon={{ name: "delete", ...menuActionIcon }} onPress={() => onDelete(item.key, () => setRevision(prev => prev + 1))} />}
                                    {onEdit && !item.readOnly && <IconButton icon={{ name: "edit", ...menuActionIcon }} onPress={() => onEdit(item.key, () => setRevision(prev => prev + 1))} />}
                                    {onExport && !item.readOnly && <IconButton icon={{ name: "share-social-outline", type: "Ionicons", ...menuActionIcon }} onPress={() => onExport(item.key)} />}
                                </View>}
                        </View>
                        <View style={gStyles.horizontalSeperator} />
                    </View>

                ))}
            </ScrollView>
        }
    </FadeInView>
}


interface DiePickerProps {
    open: boolean;
    height: number;
    onClose: () => void;
    onSelect: (item: string) => void;
    onDelete?: (name: string, afterDelete: () => void) => void;
    onEdit?: (name: string, afterSave: () => void) => void;
    onCreate?: () => void;
    onExport?: (name: string) => void;
    currentDie: string;
    isNarrow: boolean;
    spinner?: boolean; // picking the spinner's template: show spinner previews and spinner-only templates
}
export function DiePicker({ open, height, currentDie, onClose, onSelect, onDelete, onEdit, onCreate, onExport, isNarrow, spinner }: DiePickerProps) {
    const [list, setList] = useState<List[]>([]);
    const [revision, setRevision] = useState<number>(0);

    useEffect(() => {
        if (open) {
            ListElements(Folders.DiceTemplates).then(list => {
                setList(list.filter(item => spinner ? !item.diceOnly : !item.spinnerOnly));
            })
        }
    }, [open, revision, spinner]);

    const dir: ViewStyle = { direction: isRTL() ? "rtl" : "ltr" };
    const create = onCreate && <IconButton icon={{ name: "plus", color: colors.titleBlue }} onPress={() => onCreate()} text={translate("Create")} />
    return <FadeInView height={open ? height : 0} onClose={onClose}
        style={[gStyles.pickerView]}>
        <View style={[gStyles.pickerTitleHost, dir]}>
            <Text allowFontScaling={false} style={gStyles.pickerTitleText}>{
                translate(spinner ? "SelectSpinnerTitle" : "SelectDiceTitle")
            }</Text>
            <View style={[{ flexDirection: "row", alignItems: "center" }, dir]}>
                {!isNarrow && create}
                <MyIcon info={{name:"close", size:45}} onPress={onClose} />
            </View>


        </View>
        {isNarrow && <View style={{}} >{create}</View>}

        <View style={[gStyles.horizontalSeperator, { marginBottom: 10 }]} />

        {
            !list || list.length == 0 ?
                <Text allowFontScaling={false} style={{ fontSize: 25, margin: 25 }}>{translate("NoItemsFound")}</Text> :
                <ScrollView style={[styles.listScroll, { direction: isRTL() ? "rtl" : "ltr" }]}>
                    {list.map(item => (
                        <View key={item.key} style={styles.itemHost}>
                            <View style={[styles.itemRow, isRTL() ? { flexDirection: "row" } : { flexDirection: "row" }]}>
                                <Pressable style={{ flex: 1, flexDirection: "row" }} onPress={() => onSelect(item.key)}>
                                    <RadioButton selected={currentDie == item.key} />
                                    <View style={[styles.listItem, isRTL() ? { direction: "rtl" } : {}]} key={item.key} >
                                        {item && spinner && <SpinnerPreview size={45} facesInfo={item.faces && item.faces.length > 0 ? item.faces : item.image!} />}
                                        {item && !spinner && item.image && (Platform.OS === 'android' ? <IsoCubePreview size={45} facesInfo={item.image} /> : <DicePreview size={45} facesInfo={item.image} />)}
                                        {item && !spinner && !item.image && (Platform.OS === 'android' ? <IsoCubePreview size={45} facesInfo={item.faces!} /> : <DicePreview size={45} facesInfo={item.faces!} />)}
                                        <Text
                                            allowFontScaling={false}
                                            numberOfLines={1}
                                            ellipsizeMode="tail"
                                            style={{
                                                textAlign: (isRTL() ? "right" : "left"),
                                                fontSize: 28, paddingLeft: 10, paddingRight: 10,
                                                paddingTop: 10, paddingBottom: 10,
                                            }}>{item.name}</Text>
                                    </View>
                                </Pressable>
                                <View style={{ flexDirection: "row-reverse", width: isNarrow ? "25%" : "40%" }}>
                                    {onDelete && !item.readOnly && <IconButton icon={{ name: "delete", ...menuActionIcon }} onPress={() => onDelete(item.key, () => setRevision(prev => prev + 1))} />}
                                    {onEdit && !item.readOnly && <IconButton icon={{ name: "edit", ...menuActionIcon }} onPress={() => onEdit(item.key, () => setRevision(prev => prev + 1))} />}
                                    {onExport && !item.readOnly && <IconButton icon={{ name: "share-social-outline", type: "Ionicons", ...menuActionIcon }} onPress={() => onExport(item.key)} />}

                                </View>
                            </View>
                            <View style={gStyles.horizontalSeperator} />
                        </View>

                    ))}
                </ScrollView>
        }
    </FadeInView >
}




const styles = StyleSheet.create({
    closeButton: {
        position: "absolute",
        right: 10,
    },
    menu: {
        position: "absolute",
        minWidth: 200,
        backgroundColor: "white",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "#DDDDDD",
        paddingVertical: 4,
        boxShadow: [{ offsetX: 0, offsetY: 4, color: "rgba(0,0,0,0.2)", blurRadius: 12 }],
        elevation: 8,
    },
    menuItem: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    menuItemSeparator: {
        borderTopWidth: 1,
        borderTopColor: "#EEEEEE",
    },
    menuItemText: {
        fontSize: 22,
        color: colors.titleBlue,
        marginInlineStart: 12,
    },
    itemHost: {
        width: "95%",
        justifyContent: "center",
        alignItems: "center",

    },
    itemRow: {
        width: "95%",
        justifyContent: "flex-end",
        alignItems: "center",
    },
    listItem: {
        width: "60%",
        flexDirection: "row",
        paddingLeft: 10,
        paddingRight: 10,
        flex: 1,
    },
    listScroll: {
        //padding: "5%",
        //width: "100%",
    },
    pickerImage: {
        width: 45,
        height: 45,
    },

});