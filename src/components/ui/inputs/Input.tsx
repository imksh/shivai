import React, { useState, useRef, useEffect } from "react";
import {
  View,
  TextInput,
  TextInputProps,
  TouchableOpacity,
} from "react-native";
import { useColorScheme } from "nativewind";
import { Colors } from "../../../constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Txt } from "../../common/Typography";

export type InputSize = "xs" | "sm" | "regular" | "base" | "md" | "lg";

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightIconPress?: () => void;
  helperText?: string;
  containerStyle?: import("react-native").StyleProp<
    import("react-native").ViewStyle
  >;
  labelOnBorder?: boolean;
  className?: string;
  weight?: "normal" | "medium" | "bold" | "semibold" | "black";
  size?: InputSize;
}

export default function Input({
  label,
  error,
  leftIcon,
  rightIcon,
  onRightIconPress,
  helperText,
  style,
  containerStyle,
  labelOnBorder = false,
  className = "mb-2",
  weight = "normal",
  size = "regular",
  ...props
}: InputProps) {
  const { colorScheme } = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const [isFocused, setIsFocused] = useState(false);

  const {
    value,
    defaultValue,
    onChangeText,
    onFocus,
    onBlur,
    autoCorrect,
    spellCheck,
    autoComplete,
    ...restProps
  } = props;

  const isControlled = value !== undefined;
  const initialValue =
    value !== undefined && value !== null
      ? String(value)
      : defaultValue !== undefined && defaultValue !== null
        ? String(defaultValue)
        : "";

  const lastNativeTextRef = useRef<string>(initialValue);
  const [externalVersion, setExternalVersion] = useState(0);

  const inputRef = useRef<any>(null);

  // Sync external changes (e.g. form reset, barcode scan, clear button, value clamping).
  // If `props.value` differs from the last text reported natively:
  // - If focused: update native props without remounting to keep keyboard and focus.
  // - If not focused: bump externalVersion so native input remounts with new defaultValue.
  useEffect(() => {
    if (!isControlled) return;
    const incoming = value !== null && value !== undefined ? String(value) : "";
    if (incoming === lastNativeTextRef.current) {
      return;
    }

    lastNativeTextRef.current = incoming;

    if (isFocused) {
      inputRef.current?.setNativeProps({ text: incoming });
      return;
    }

    const timer = setTimeout(() => {
      setExternalVersion((v) => v + 1);
    }, 0);
    return () => clearTimeout(timer);
  }, [value, isControlled, isFocused]);

  const handleChangeText = (text: string) => {
    lastNativeTextRef.current = text;
    onChangeText?.(text);
  };

  const borderColor = error
    ? theme.error
    : isFocused
      ? theme.primary
      : theme.base300;

  const inputHeight =
    size === "xs"
      ? 36
      : size === "sm"
        ? 40
        : size === "regular" || size === "base"
          ? 48
          : size === "lg"
            ? 64
            : 52;
  const inputFontSize =
    size === "xs"
      ? 12
      : size === "sm"
        ? 13
        : size === "regular" || size === "base"
          ? 14
          : size === "lg"
            ? 16
            : 15;
  const iconSize =
    size === "xs"
      ? 14
      : size === "sm"
        ? 16
        : size === "regular" || size === "base"
          ? 18
          : size === "lg"
            ? 24
            : 20;
  const labelSize =
    size === "xs" || size === "sm" ? "xs" : size === "lg" ? "lg" : "base";

  const effectiveDefaultValue = isControlled
    ? value !== null && value !== undefined
      ? String(value)
      : ""
    : defaultValue;

  return (
    <View
      className={`${className} relative ${props.editable === false ? "opacity-50" : ""}`}
    >
      {!labelOnBorder && label && (
        <Txt
          color={theme.baseContent}
          style={{ marginBottom: size === "xs" ? 0 : 6 }}
          weight={weight}
          variant={labelSize}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {label} {error ? "*" : ""}{" "}
        </Txt>
      )}

      {labelOnBorder && label && (
        <View
          style={{
            position: "absolute",
            top: -6,
            left: 12,
            backgroundColor: theme.base200,
            paddingHorizontal: 6,
            zIndex: 10,
          }}
        >
          <Txt
            color={
              error ? theme.error : isFocused ? theme.primary : theme.secondary
            }
            variant="xs"
            weight="semibold"
          >
            {label} {error ? "*" : ""}
          </Txt>
        </View>
      )}

      <View
        style={[
          {
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: theme.base200,
            borderWidth: 1,
            borderColor,
            borderRadius: 12,
            paddingHorizontal: size === "xs" || size === "sm" ? 10 : 12,
            height: inputHeight,
          },
          containerStyle,
        ]}
      >
        {leftIcon && (
          <Ionicons
            name={leftIcon}
            size={iconSize}
            color={isFocused ? theme.primary : theme.secondary}
            style={{
              marginRight: size === "sm" || size === "regular" ? 2 : 4,
            }}
          />
        )}

        <TextInput
          ref={inputRef}
          key={externalVersion}
          defaultValue={effectiveDefaultValue}
          style={[
            {
              flex: 1,
              color: theme.baseContent,
              fontSize: inputFontSize,
              height: "100%",
            },
            style,
          ]}
          placeholderTextColor={theme.secondary}
          autoCorrect={autoCorrect ?? false}
          spellCheck={spellCheck ?? false}
          autoComplete={autoComplete}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          onChangeText={handleChangeText}
          {...restProps}
        />

        {rightIcon && (
          <TouchableOpacity
            onPress={onRightIconPress}
            disabled={!onRightIconPress}
          >
            <Ionicons
              name={rightIcon}
              size={iconSize}
              color={theme.secondary}
              style={{
                marginLeft: size === "sm" || size === "regular" ? 2 : 4,
              }}
            />
          </TouchableOpacity>
        )}
      </View>

      {(error || helperText) && (
        <Txt
          style={{
            color: error ? theme.error : theme.secondary,
            fontSize: 12,
            marginTop: 4,
            marginLeft: 4,
          }}
        >
          {error || helperText}
        </Txt>
      )}
    </View>
  );
}
