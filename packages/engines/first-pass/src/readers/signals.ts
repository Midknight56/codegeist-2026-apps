// Signals found in program text: names of calls and screens that a rule asks about.
// A signal is only "found" or "not found". The team's answer decides.

export interface TextSignals {
  signIn: boolean;
  thirdPartyLogin: boolean;
  appleLogin: boolean;
  createAccount: boolean;
  deleteAccount: boolean;
  termsLink: boolean;
  privacyLink: boolean;
  /** required reason categories whose API names appear in the text */
  apis: string[];
  /** permission keys (NS...UsageDescription) whose API names appear in the text */
  permissionApis: string[];
}

const API_PATTERNS: [string, RegExp][] = [
  ['NSPrivacyAccessedAPICategoryUserDefaults', /NSUserDefaults|UserDefaults/],
  ['NSPrivacyAccessedAPICategoryFileTimestamp', /NSFileModificationDate|NSFileCreationDate|getattrlist|(?<![A-Za-z0-9])_?fstat(?![A-Za-z0-9_])/],
  ['NSPrivacyAccessedAPICategorySystemBootTime', /systemUptime|mach_absolute_time/],
  ['NSPrivacyAccessedAPICategoryDiskSpace', /volumeAvailableCapacity|NSFileSystemFreeSize|(?<![A-Za-z0-9])_?statfs(?![A-Za-z0-9_])/],
  ['NSPrivacyAccessedAPICategoryActiveKeyboards', /activeInputModes/],
];

const PERMISSION_APIS: [string, RegExp][] = [
  // the system's picture picker is not here: it chooses from the library with no permission, so its name says nothing
  ['NSCameraUsageDescription', /AVCaptureDevice|AVCaptureSession|launchCamera|expo-camera/],
  ['NSPhotoLibraryUsageDescription', /PHPhotoLibrary|PHPickerViewController|launchImageLibrary|expo-image-picker|expo-media-library/],
  ['NSMicrophoneUsageDescription', /AVAudioRecorder|requestRecordPermission|AVAudioApplication|Audio\.Recording/],
  ['NSSpeechRecognitionUsageDescription', /SFSpeechRecognizer/],
  ['NSUserTrackingUsageDescription', /ATTrackingManager|requestTrackingAuthorization|requestTrackingPermission/],
  ['NSLocationWhenInUseUsageDescription', /CLLocationManager|requestWhenInUseAuthorization|expo-location/],
  ['NSContactsUsageDescription', /CNContactStore|expo-contacts/],
];

export function textSignals(text: string): TextSignals {
  return {
    signIn: /\bsignIn(With\w+)?\(|\bsignUp(With\w+)?\(|createUserWith\w*|FirebaseAuth|Auth\.auth\(\)|signInAnonymously\(|FIRAuth|signInWithCredential|signInWithEmail/.test(text),
    thirdPartyLogin: /signInWithGoogle\(|GoogleSignin\.|@react-native-google-signin|LoginManager\.logInWith|FacebookAuthProvider|GoogleSignIn|FBSDKLoginKit/.test(text),
    appleLogin: /signInWithApple\(|AppleAuthentication\.|expo-apple-authentication|ASAuthorizationApple/.test(text),
    createAccount: /\bsignUp(With\w+)?\(|createUserWith\w*|createAccount\(|\.signUp\(/.test(text),
    deleteAccount: /delete[-_]?account|deleteAccount/i.test(text),
    termsLink: /termsUrl|terms of (use|service)|\beula\b/i.test(text),
    privacyLink: /privacyUrl|privacy policy/i.test(text),
    apis: API_PATTERNS.filter(([, re]) => re.test(text)).map(([n]) => n),
    permissionApis: PERMISSION_APIS.filter(([, re]) => re.test(text)).map(([n]) => n),
  };
}
