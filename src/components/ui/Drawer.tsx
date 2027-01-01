/* eslint-disable react-hooks/immutability */
import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from "react";
import {
  View,
  TouchableWithoutFeedback,
  Dimensions,
  StyleSheet,
  Platform,
  BackHandler,
  ViewStyle,
  Keyboard,
  LayoutAnimation,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  runOnJS,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Portal } from "react-native-paper";
import { useColorScheme } from "nativewind";
import { Colors } from "../../constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "../common/Typography";
import ScrollContainer from "./layout/ScrollContainer";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export type DrawerPosition = "top" | "bottom" | "left" | "right";

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  position?: DrawerPosition;
  sizePercent?: number; // e.g. 0.5 for 50% of the screen height (top/bottom) or width (left/right)
  heightPercent?: number; // backwards compatibility alias for top/bottom
  widthPercent?: number; // backwards compatibility alias for left/right
  showHandle?: boolean;
  zIndex?: number;
  title?: string;
  subtitle?: string;
  titlePosition?: "center" | "left" | "right";
  footer?: React.ReactNode;
  scrollContainer?: boolean;
  avoidKeyboard?: boolean;
  paddingHorizontal?: string;
  borderRadius?: number;
  backgroundFade?: boolean;
  onBackPress?: () => void;
}

function Drawer({
  isOpen,
  onClose,
  children,
  position = "bottom",
  sizePercent,
  heightPercent,
  widthPercent,
  showHandle = true,
  zIndex = 50,
  title,
  subtitle,
  titlePosition = "center",
  footer,
  scrollContainer = true,
  avoidKeyboard = false,
  paddingHorizontal = "px-3",
  borderRadius = 30,
  backgroundFade = true,
  onBackPress,
}: DrawerProps) {
  const { colorScheme } = useColorScheme();
  const colors = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();

  const isVertical = position === "top" || position === "bottom";
  const defaultPercent = isVertical ? 0.8 : 0.75;
  const resolvedPercent =
    sizePercent ??
    (isVertical ? heightPercent : widthPercent) ??
    defaultPercent;

  const DRAWER_SIZE = isVertical
    ? SCREEN_HEIGHT * resolvedPercent
    : SCREEN_WIDTH * resolvedPercent;

  const getClosedOffset = useCallback(() => {
    switch (position) {
      case "top":
      case "left":
        return -DRAWER_SIZE;
      case "bottom":
      case "right":
        return DRAWER_SIZE;
    }
  }, [position, DRAWER_SIZE]);

  const translate = useSharedValue(getClosedOffset());
  const backdropOpacity = useSharedValue(0);
  const [isRendered, setIsRendered] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const wasOpenRef = useRef(isOpen);

  useEffect(() => {
    if (!isOpen || !avoidKeyboard) {
      return;
    }

    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const showSub = Keyboard.addListener(showEvent, (e) => {
      try {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      } catch {}
      setKeyboardHeight(e.endCoordinates.height);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      try {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      } catch {}
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [isOpen, avoidKeyboard]);

  const activeKeyboardHeight = isOpen && avoidKeyboard ? keyboardHeight : 0;

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      Keyboard.dismiss();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  if (isOpen && !isRendered) {
    setIsRendered(true);
  }

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((event) => {
          if (position === "bottom") {
            if (event.translationY > 0) {
              translate.value = event.translationY;
            }
          } else if (position === "top") {
            if (event.translationY < 0) {
              translate.value = event.translationY;
            }
          } else if (position === "left") {
            if (event.translationX < 0) {
              translate.value = event.translationX;
            }
          } else if (position === "right") {
            if (event.translationX > 0) {
              translate.value = event.translationX;
            }
          }
        })
        .onEnd((event) => {
          let shouldClose = false;
          if (position === "bottom") {
            shouldClose =
              event.translationY > DRAWER_SIZE * 0.3 || event.velocityY > 500;
          } else if (position === "top") {
            shouldClose =
              event.translationY < -DRAWER_SIZE * 0.3 || event.velocityY < -500;
          } else if (position === "left") {
            shouldClose =
              event.translationX < -DRAWER_SIZE * 0.3 || event.velocityX < -500;
          } else if (position === "right") {
            shouldClose =
              event.translationX > DRAWER_SIZE * 0.3 || event.velocityX > 500;
          }

          if (shouldClose) {
            runOnJS(onClose)();
          } else {
            translate.value = withTiming(0, {
              duration: 300,
              easing: Easing.out(Easing.ease),
            });
          }
        }),
    [position, DRAWER_SIZE, onClose, translate],
  );

  useEffect(() => {
    const closedOffset = getClosedOffset();
    if (isOpen) {
      translate.value = withTiming(0, {
        duration: 300,
        easing: Easing.out(Easing.ease),
      });
      backdropOpacity.value = withTiming(0.4, { duration: 300 });
    } else {
      translate.value = withTiming(closedOffset, {
        duration: 300,
        easing: Easing.in(Easing.ease),
      });
      backdropOpacity.value = withTiming(0, { duration: 300 }, (finished) => {
        if (finished) {
          runOnJS(setIsRendered)(false);
        }
      });
    }
  }, [isOpen, getClosedOffset, translate, backdropOpacity]);

  useEffect(() => {
    if (!isOpen) return;

    const backAction = () => {
      if (onBackPress) {
        onBackPress();
      } else {
        onClose();
      }
      return true;
    };

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction,
    );

    return () => backHandler.remove();
  }, [isOpen, onBackPress, onClose]);

  const drawerAnimatedStyle = useAnimatedStyle(() => {
    if (position === "left" || position === "right") {
      return {
        transform: [{ translateX: translate.value }],
      };
    }
    return {
      transform: [{ translateY: translate.value }],
    };
  });

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const getContainerStyle = (): ViewStyle => {
    const baseShadow: ViewStyle = {
      backgroundColor: colors.base100,
      elevation: 24,
      shadowColor: "#000",
      shadowOpacity: 0.15,
      shadowRadius: 15,
      overflow: "hidden",
    };

    switch (position) {
      case "top":
        return {
          ...baseShadow,
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: DRAWER_SIZE,
          borderBottomLeftRadius: borderRadius,
          borderBottomRightRadius: borderRadius,
          shadowOffset: { width: 0, height: 5 },
          paddingTop: insets.top > 0 ? insets.top : 20,
          paddingBottom: insets.bottom > 0 ? insets.bottom : 20,
        };
      case "bottom": {
        const effectiveBottom = activeKeyboardHeight;
        const availableHeight =
          SCREEN_HEIGHT - effectiveBottom - (insets.top > 0 ? insets.top : 20);
        const resolvedHeight =
          activeKeyboardHeight > 0
            ? Math.min(DRAWER_SIZE, availableHeight)
            : DRAWER_SIZE;

        return {
          ...baseShadow,
          position: "absolute",
          bottom: effectiveBottom,
          left: 0,
          right: 0,
          height: resolvedHeight,
          maxHeight: availableHeight,
          borderTopLeftRadius: borderRadius,
          borderTopRightRadius: borderRadius,
          shadowOffset: { width: 0, height: -5 },
          paddingBottom: footer
            ? 0
            : effectiveBottom > 0
              ? 10
              : insets.bottom > 0
                ? insets.bottom
                : 20,
        };
      }
      case "left":
        return {
          ...baseShadow,
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: DRAWER_SIZE,
          shadowOffset: { width: 5, height: 0 },
          paddingTop: insets.top > 0 ? insets.top : 20,
          paddingBottom: footer ? 0 : insets.bottom > 0 ? insets.bottom : 20,
          paddingLeft: insets.left > 0 ? insets.left : 0,
        };
      case "right":
        return {
          ...baseShadow,
          position: "absolute",
          top: 0,
          bottom: 0,
          right: 0,
          width: DRAWER_SIZE,
          shadowOffset: { width: -5, height: 0 },
          paddingTop: insets.top > 0 ? insets.top : 20,
          paddingBottom: footer ? 0 : insets.bottom > 0 ? insets.bottom : 20,
          paddingRight: insets.right > 0 ? insets.right : 0,
        };
    }
  };

  if (!isRendered && !isOpen) return null;

  const headerAlign =
    titlePosition === "left"
      ? "items-start"
      : titlePosition === "right"
        ? "items-end"
        : "items-center";

  const renderHeader = () => {
    if (!title && !subtitle) return null;
    return (
      <View
        className={`pb-4 px-6 ${
          !showHandle && position === "bottom" ? "pt-5" : ""
        } ${headerAlign}`}
      >
        {title ? (
          <Txt
            variant="lg"
            weight="bold"
            align={titlePosition}
            className="text-base-content"
          >
            {title}
          </Txt>
        ) : null}
        {subtitle ? (
          <Txt
            variant="xs"
            align={titlePosition}
            className="text-base-content/60 mt-0.5"
          >
            {subtitle}
          </Txt>
        ) : null}
      </View>
    );
  };

  const renderFooter = () => {
    if (!footer) return null;
    const isKeyboardActive = activeKeyboardHeight > 0;
    const bottomPadding = isKeyboardActive
      ? 12
      : position === "bottom" || position === "left" || position === "right"
        ? Math.max(insets.bottom, 16)
        : 16;
    return (
      <View
        style={{
          paddingTop: 12,
          paddingHorizontal: 16,
          paddingBottom: bottomPadding,
          borderTopWidth: 1,
          borderTopColor: colors.base300,
          backgroundColor: colors.base100,
          zIndex: 20,
        }}
      >
        {footer}
      </View>
    );
  };

  if (!isOpen && !isRendered) {
    return null;
  }

  return (
    <Portal>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={[StyleSheet.absoluteFill, { zIndex }]}>
          {/* Backdrop Overlay */}
          <TouchableWithoutFeedback onPress={onClose}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                backgroundFade && { backgroundColor: "#000" },
                backdropAnimatedStyle,
              ]}
            />
          </TouchableWithoutFeedback>

          {/* Sliding Drawer Panel */}
          <Animated.View style={[getContainerStyle(), drawerAnimatedStyle]}>
            {position === "bottom" && (
              <View style={{ flex: 1, height: "100%", overflow: "hidden" }}>
                {showHandle && (
                  <GestureDetector gesture={panGesture}>
                    <View
                      className={`items-center pt-4 ${
                        title || subtitle ? "pb-3" : "pb-6"
                      } bg-base-100 rounded-t-[30px]`}
                      style={{ zIndex: 10 }}
                    >
                      <View className="w-16 h-1.5 rounded-full bg-base-300" />
                    </View>
                  </GestureDetector>
                )}
                {renderHeader()}
                {scrollContainer ? (
                  <ScrollContainer
                    className={`flex-1 ${paddingHorizontal}`}
                    contentContainerStyle={{ paddingBottom: 16 }}
                    style={{ flex: 1 }}
                  >
                    {children}
                  </ScrollContainer>
                ) : (
                  <View
                    className={`flex-1 ${paddingHorizontal}`}
                    style={{ flex: 1 }}
                  >
                    {children}
                  </View>
                )}
                {renderFooter()}
              </View>
            )}

            {position === "top" && (
              <View style={{ flex: 1, height: "100%", overflow: "hidden" }}>
                {renderHeader()}
                {scrollContainer ? (
                  <ScrollContainer
                    className={`flex-1 ${paddingHorizontal}`}
                    contentContainerStyle={{ paddingBottom: 16 }}
                    style={{ flex: 1 }}
                  >
                    {children}
                  </ScrollContainer>
                ) : (
                  <View
                    className={`flex-1 ${paddingHorizontal}`}
                    style={{ flex: 1 }}
                  >
                    {children}
                  </View>
                )}
                {renderFooter()}
                {showHandle && (
                  <GestureDetector gesture={panGesture}>
                    <View
                      className="items-center pt-4 pb-6 bg-base-100 rounded-b-[30px]"
                      style={{ zIndex: 10 }}
                    >
                      <View className="w-16 h-1.5 rounded-full bg-base-300" />
                    </View>
                  </GestureDetector>
                )}
              </View>
            )}

            {position === "left" && (
              <View
                style={{
                  flex: 1,
                  height: "100%",
                  flexDirection: "row",
                  overflow: "hidden",
                }}
              >
                <View style={{ flex: 1, overflow: "hidden" }}>
                  {renderHeader()}
                  {scrollContainer ? (
                    <ScrollContainer
                      className={`flex-1 ${paddingHorizontal}`}
                      contentContainerStyle={{ paddingBottom: 16 }}
                      style={{ flex: 1 }}
                    >
                      {children}
                    </ScrollContainer>
                  ) : (
                    <View
                      className={`flex-1 ${paddingHorizontal}`}
                      style={{ flex: 1, overflow: "hidden" }}
                    >
                      {children}
                    </View>
                  )}
                  {renderFooter()}
                </View>
                {showHandle && (
                  <GestureDetector gesture={panGesture}>
                    <View
                      className="justify-center items-center px-3 bg-base-100 rounded-r-[30px]"
                      style={{ zIndex: 10 }}
                    >
                      <View className="w-1.5 h-16 rounded-full bg-base-300" />
                    </View>
                  </GestureDetector>
                )}
              </View>
            )}

            {position === "right" && (
              <View
                style={{
                  flex: 1,
                  height: "100%",
                  flexDirection: "row",
                  overflow: "hidden",
                }}
              >
                {showHandle && (
                  <GestureDetector gesture={panGesture}>
                    <View
                      className="justify-center items-center px-3 bg-base-100 rounded-l-[30px]"
                      style={{ zIndex: 10 }}
                    >
                      <View className="w-1.5 h-16 rounded-full bg-base-300" />
                    </View>
                  </GestureDetector>
                )}
                <View style={{ flex: 1, overflow: "hidden" }}>
                  {renderHeader()}
                  {scrollContainer ? (
                    <ScrollContainer
                      className={`flex-1 ${paddingHorizontal}`}
                      contentContainerStyle={{ paddingBottom: 16 }}
                      style={{ flex: 1 }}
                    >
                      {children}
                    </ScrollContainer>
                  ) : (
                    <View
                      className={`flex-1 ${paddingHorizontal}`}
                      style={{ flex: 1 }}
                    >
                      {children}
                    </View>
                  )}
                  {renderFooter()}
                </View>
              </View>
            )}
          </Animated.View>
        </View>
      </View>
    </Portal>
  );
}

export default Drawer;
