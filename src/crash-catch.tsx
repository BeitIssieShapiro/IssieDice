import Clipboard from '@react-native-clipboard/clipboard';
import { Alert } from 'react-native';
import { setJSExceptionHandler } from 'react-native-exception-handler';

const errorHandler = (error: Error, isFatal: boolean): void => {
    const err = `Error: ${isFatal?"Fatal":""} ${error.name} ${error.message}
    Stack Trace: 
    ${error.stack}`;
    nativeErrorHandler(err);
};

const nativeErrorHandler = (exceptionMsg: string): void => {
    Alert.alert("Unexpected error occured", exceptionMsg, [{ text: "OK" }, {text:"Copy", onPress:()=>{
        Clipboard.setString(exceptionMsg);
    }}])
}

export function InitCrashCatch() {
    setJSExceptionHandler(errorHandler, true);
    // No native handler: react-native-exception-handler swallows native crashes (iOS: signal handler that spins the
    // run loop forever; Android: skips the default handler) - the app hangs instead of crashing, and the crash never
    // reaches Xcode Organizer / TestFlight / Play Console. Let the OS (or a crash reporter) handle native crashes.
}
