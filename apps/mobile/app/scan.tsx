import { Ionicons } from "@expo/vector-icons";
import { CameraView } from "expo-camera";
import { router } from "expo-router";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Alert,
  Image,
  Pressable,
  Platform,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "../src/design/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { PrimaryButton } from "../src/onboarding/components";
import { ScanAction, ScanPageReview } from "../src/documents/ScanPageReview";
import { UsageLimitNoticeCard, useUsageLimitNotice } from "../src/subscription/UsageLimitNotice";
import { scanStyles as s } from "../src/documents/scanStyles";
import { useScanner } from "../src/documents/useScanner";
type Scanner = ReturnType<typeof useScanner>;
export default function ScanDocumentScreen() {
  const scanner = useScanner();
  const { theme, permission, requestPermission, draft, discard } = scanner;
  if (!permission)
    return (
      <View style={[s.center, { backgroundColor: "#000" }]}>
        <ActivityIndicator color="#FFF" />
      </View>
    );
  if (!permission.granted)
    return (
      <SafeAreaView style={[s.page, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={s.permission}>
          <Text accessibilityRole="header" style={[s.permissionTitle, { color: theme.text }]}>
            Scan with your camera
          </Text>
          <Text style={[s.permissionCopy, { color: theme.mutedText }]}>
            Take photos of every sheet, then tap Finish scan to save them together as one document.
          </Text>
          <View style={s.permissionButton}>
            <PrimaryButton
              label={permission.canAskAgain === false ? "Open settings" : "Allow camera"}
              on_press={() =>
                void (permission.canAskAgain === false ? Linking.openSettings() : requestPermission())
              }
            />
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.cancelButton}>
            <Text style={[s.cancelText, { color: theme.text }]}>Not now</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  if (!draft.ready)
    return (
      <SafeAreaView style={[s.page, { backgroundColor: theme.background }]}>
        <ScrollView contentContainerStyle={s.permission}>
          <Text
            accessibilityRole={draft.error ? "alert" : "text"}
            style={[s.permissionCopy, { color: theme.text }]}
          >
            {draft.error || "Loading your saved scan…"}
          </Text>
          {draft.error ? (
            <View style={s.permissionButton}>
              <PrimaryButton label="Discard unreadable scan" on_press={discard} />
            </View>
          ) : (
            <ActivityIndicator />
          )}
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={s.cancelButton}>
            <Text style={[s.cancelText, { color: theme.text }]}>Close scanner</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  return <ScannerView scanner={scanner} />;
}
function ScannerView({ scanner }: { scanner: Scanner }) {
  // One limit notice for both views: its Votic Plus sheet opens even when Finish scan is tapped under the camera.
  const limitNotice = useUsageLimitNotice();
  const {
    cameraRef,
    draft,
    cameraMode,
    setCameraReady,
    busy,
    processingPage,
    torch,
    setTorch,
    pages,
    current,
    show_page,
    add_page,
    rotate,
    move,
    remove_page,
    finish_scan,
    close,
  } = scanner;
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {current ? (
        <Image source={{ uri: current.uri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
      ) : (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          animateShutter={false}
          onCameraReady={() => setCameraReady(true)}
          onMountError={() => {
            setCameraReady(false);
            Alert.alert("Camera unavailable", "Check camera access in Settings and try again.");
          }}
        />
      )}
      <SafeAreaView style={s.overlay}>
        <View style={s.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
            disabled={busy}
            onPress={() => void close()}
            style={s.roundButton}
          >
            <Ionicons name="close" size={25} color="#FFF" />
          </Pressable>
          <View
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${pages.length} pages in one document`}
            style={s.counter}
          >
            <Text style={s.counterText}>
              {pages.length
                ? `${pages.length} ${pages.length === 1 ? "page" : "pages"} · 1 document`
                : "Scan document"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torch ? "Turn flash off" : "Turn flash on"}
            disabled={busy || !cameraMode}
            onPress={() => setTorch((value) => !value)}
            style={s.roundButton}
          >
            <Ionicons name={torch ? "flash" : "flash-outline"} size={23} color="#FFF" />
          </Pressable>
        </View>
        {current ? (
          <ScanPageReview
            draft={draft.draft}
            selected={current.id}
            busy={busy}
            progress={processingPage ? `Reading page ${processingPage} of ${pages.length}` : null}
            on_title={draft.rename}
            on_select={show_page}
            on_add={() => add_page()}
            on_retake={() => add_page(current.id)}
            on_rotate={() => void rotate()}
            on_move={(direction) => void move(direction)}
            on_remove={remove_page}
            on_finish={() => void finish_scan()}
            limitNotice={limitNotice}
          />
        ) : (
          <>
            <ScannerCapture scanner={scanner} />
            <UsageLimitNoticeCard {...limitNotice} sheetOnly />
          </>
        )}
        <ScannerFooter scanner={scanner} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function ScannerCapture({ scanner }: { scanner: Scanner }) {
  const { pages, retakeId, busy, cameraReady, show_page, capture, scanAllowance } = scanner;
  return (
    <View style={{ flex: 1, justifyContent: "space-between" }}>
      <View pointerEvents="none" style={s.guideWrap}>
        <View style={s.guide}>
          <View style={[s.corner, s.topLeft]} />
          <View style={[s.corner, s.topRight]} />
          <View style={[s.corner, s.bottomLeft]} />
          <View style={[s.corner, s.bottomRight]} />
        </View>
        <Text style={s.hint}>
          {retakeId
            ? "Retake this page. Your other pages are kept."
            : "Photograph each sheet. Finish them as one document."}
        </Text>
        {scanAllowance ? (
          <Text accessibilityLiveRegion="polite" style={s.hint}>
            {scanAllowance}
          </Text>
        ) : null}
      </View>
      <View style={s.captureBar}>
        {pages.length ? (
          <ScanAction label="Review pages" on_press={() => show_page(pages.at(-1)!.id)} disabled={busy} />
        ) : (
          <View style={s.sideSlot} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          accessibilityState={{ disabled: busy || !cameraReady }}
          disabled={busy || !cameraReady}
          onPress={() => void capture()}
          style={s.shutterOuter}
        >
          <View style={[s.shutterInner, { opacity: busy || !cameraReady ? 0.5 : 1 }]} />
        </Pressable>
        <View style={s.sideSlot} />
      </View>
    </View>
  );
}
function ScannerFooter({ scanner }: { scanner: Scanner }) {
  const { draft, pages, busy, discard } = scanner;
  return (
    <View style={s.footer}>
      <Text
        accessibilityLiveRegion="polite"
        accessibilityRole={draft.error ? "alert" : "text"}
        style={s.footerText}
      >
        {draft.error ||
          (Platform.OS === "web"
            ? "Keep this tab open. Photos aren't retained after a reload."
            : "Scan draft kept on this device until finished or discarded.")}
      </Text>
      {pages.length > 0 && !busy ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Discard scan"
          onPress={discard}
          style={{ minHeight: 48, justifyContent: "center" }}
        >
          <Text style={[s.footerText, s.footerAction]}>Discard scan</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
