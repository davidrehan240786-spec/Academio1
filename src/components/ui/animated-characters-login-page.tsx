"use client";

import React, { useState, useEffect, useRef } from "react";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import { Checkbox } from "./checkbox";
import { 
  Eye, 
  EyeOff, 
  Sparkles, 
  GraduationCap, 
  Shield, 
  UserCheck, 
  BookOpen, 
  ArrowLeft,
  CheckCircle2,
  LogIn,
  UserPlus,
  ChevronDown,
  AlertCircle,
  Mail,
  RefreshCw,
  Clock,
  KeyRound,
  Lock
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useApp } from "../../context/AppContext";
import { DepartmentSelectField } from "../common/DepartmentSelectField";
import { validateStrongPassword } from "../../lib/supabase/auth";

interface PupilProps {
  size?: number;
  maxDistance?: number;
  pupilColor?: string;
  forceLookX?: number;
  forceLookY?: number;
}

const Pupil = ({ 
  size = 12, 
  maxDistance = 5,
  pupilColor = "black",
  forceLookX,
  forceLookY
}: PupilProps) => {
  const [mouseX, setMouseX] = useState<number>(0);
  const [mouseY, setMouseY] = useState<number>(0);
  const pupilRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  const calculatePupilPosition = () => {
    if (!pupilRef.current) return { x: 0, y: 0 };

    if (forceLookX !== undefined && forceLookY !== undefined) {
      return { x: forceLookX, y: forceLookY };
    }

    const pupil = pupilRef.current.getBoundingClientRect();
    const pupilCenterX = pupil.left + pupil.width / 2;
    const pupilCenterY = pupil.top + pupil.height / 2;

    const deltaX = mouseX - pupilCenterX;
    const deltaY = mouseY - pupilCenterY;
    const distance = Math.min(Math.sqrt(deltaX ** 2 + deltaY ** 2), maxDistance);

    const angle = Math.atan2(deltaY, deltaX);
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;

    return { x, y };
  };

  const pupilPosition = calculatePupilPosition();

  return (
    <div
      ref={pupilRef}
      className="rounded-full"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: pupilColor,
        transform: `translate(${pupilPosition.x}px, ${pupilPosition.y}px)`,
        transition: 'transform 0.1s ease-out',
      }}
    />
  );
};

interface EyeBallProps {
  size?: number;
  pupilSize?: number;
  maxDistance?: number;
  eyeColor?: string;
  pupilColor?: string;
  isBlinking?: boolean;
  forceLookX?: number;
  forceLookY?: number;
}

const EyeBall = ({ 
  size = 48, 
  pupilSize = 16, 
  maxDistance = 10,
  eyeColor = "white",
  pupilColor = "black",
  isBlinking = false,
  forceLookX,
  forceLookY
}: EyeBallProps) => {
  const [mouseX, setMouseX] = useState<number>(0);
  const [mouseY, setMouseY] = useState<number>(0);
  const eyeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };

    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  const calculatePupilPosition = () => {
    if (!eyeRef.current) return { x: 0, y: 0 };

    if (forceLookX !== undefined && forceLookY !== undefined) {
      return { x: forceLookX, y: forceLookY };
    }

    const eye = eyeRef.current.getBoundingClientRect();
    const eyeCenterX = eye.left + eye.width / 2;
    const eyeCenterY = eye.top + eye.height / 2;

    const deltaX = mouseX - eyeCenterX;
    const deltaY = mouseY - eyeCenterY;
    const distance = Math.min(Math.sqrt(deltaX ** 2 + deltaY ** 2), maxDistance);

    const angle = Math.atan2(deltaY, deltaX);
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;

    return { x, y };
  };

  const pupilPosition = calculatePupilPosition();

  return (
    <div
      ref={eyeRef}
      className="rounded-full flex items-center justify-center transition-all duration-150"
      style={{
        width: `${size}px`,
        height: isBlinking ? '2px' : `${size}px`,
        backgroundColor: eyeColor,
        overflow: 'hidden',
      }}
    >
      {!isBlinking && (
        <div
          className="rounded-full"
          style={{
            width: `${pupilSize}px`,
            height: `${pupilSize}px`,
            backgroundColor: pupilColor,
            transform: `translate(${pupilPosition.x}px, ${pupilPosition.y}px)`,
            transition: 'transform 0.1s ease-out',
          }}
        />
      )}
    </div>
  );
};

export type LoginTabType = 'signin' | 'register' | 'verify-email' | 'forgot-password' | 'reset-password';

export function AnimatedLoginPage({ 
  onLoginSuccess,
  onBack
}: { 
  onLoginSuccess: () => void;
  onBack?: () => void;
}) {
  const {
    setCurrentRole,
    login,
    register,
    isSupabaseConfigured,
    resendVerification,
    isPasswordRecovery,
    setIsPasswordRecovery,
    mustChangePassword,
    logout,
    passwordSetupMode,
    setPasswordSetupMode,
    authCallbackError,
    clearAuthCallbackError,
    requestPasswordReset,
    updatePassword,
  } = useApp();
  const [tab, setTab] = useState<LoginTabType>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Email verification state
  const [verificationEmail, setVerificationEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [showResendPrompt, setShowResendPrompt] = useState(false);

  // Forgot Password state
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [isSendingReset, setIsSendingReset] = useState(false);

  // Reset Password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [isResetPasswordFocused, setIsResetPasswordFocused] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Timer for resend verification email cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Timer for forgot password request cooldown
  useEffect(() => {
    if (forgotCooldown <= 0) return;
    const interval = setInterval(() => {
      setForgotCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [forgotCooldown]);

  // Sync recovery / invitation / mandatory first-login password setup mode with active tab
  useEffect(() => {
    if ((isPasswordRecovery || mustChangePassword) && tab !== 'reset-password') {
      setTab('reset-password');
      setError("");
      setSuccessMsg(
        mustChangePassword
          ? "First-login password change required. Please replace your temporary password to continue."
          : passwordSetupMode === 'invite'
          ? "Invitation verified! Please set your password to activate your faculty account."
          : "Recovery session active. Please enter your new password."
      );
    }
  }, [isPasswordRecovery, mustChangePassword, passwordSetupMode]);

  // Surface URL callback errors (expired, invalid, or already-used invite/recovery links)
  useEffect(() => {
    if (authCallbackError) {
      setError(authCallbackError);
      setSuccessMsg("");
    }
  }, [authCallbackError]);

  // Sign In state
  const [email, setEmail] = useState(isSupabaseConfigured ? "" : "teacher@academio.edu");
  const [password, setPassword] = useState(isSupabaseConfigured ? "" : "••••••••");

  // Register state
  const [regFullName, setRegFullName] = useState("");
  const [regId, setRegId] = useState("");
  const [regDept, setRegDept] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regSemester, setRegSemester] = useState("5");
  const [regSection, setRegSection] = useState("A");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(true);

  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Character animation states
  const [mouseX, setMouseX] = useState<number>(0);
  const [mouseY, setMouseY] = useState<number>(0);
  const [isPurpleBlinking, setIsPurpleBlinking] = useState(false);
  const [isBlackBlinking, setIsBlackBlinking] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isLookingAtEachOther, setIsLookingAtEachOther] = useState(false);
  const [isPurplePeeking, setIsPurplePeeking] = useState(false);

  const purpleRef = useRef<HTMLDivElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  const yellowRef = useRef<HTMLDivElement>(null);
  const orangeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMouseX(e.clientX);
      setMouseY(e.clientY);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  // Blinking effect for purple character
  useEffect(() => {
    const getRandomBlinkInterval = () => Math.random() * 4000 + 3000;

    const scheduleBlink = () => {
      const blinkTimeout = setTimeout(() => {
        setIsPurpleBlinking(true);
        setTimeout(() => {
          setIsPurpleBlinking(false);
          scheduleBlink();
        }, 150);
      }, getRandomBlinkInterval());

      return blinkTimeout;
    };

    const timeout = scheduleBlink();
    return () => clearTimeout(timeout);
  }, []);

  // Blinking effect for black character
  useEffect(() => {
    const getRandomBlinkInterval = () => Math.random() * 4000 + 3000;

    const scheduleBlink = () => {
      const blinkTimeout = setTimeout(() => {
        setIsBlackBlinking(true);
        setTimeout(() => {
          setIsBlackBlinking(false);
          scheduleBlink();
        }, 150);
      }, getRandomBlinkInterval());

      return blinkTimeout;
    };

    const timeout = scheduleBlink();
    return () => clearTimeout(timeout);
  }, []);

  // Looking at each other animation when typing starts
  useEffect(() => {
    if (isTyping) {
      setIsLookingAtEachOther(true);
      const timer = setTimeout(() => {
        setIsLookingAtEachOther(false);
      }, 800);
      return () => clearTimeout(timer);
    } else {
      setIsLookingAtEachOther(false);
    }
  }, [isTyping]);

  // Purple sneaky peeking animation when typing password and it's visible
  const activePasswordLength =
    tab === 'signin'
      ? password.length
      : tab === 'reset-password'
      ? Math.max(newPassword.length, confirmNewPassword.length)
      : regPassword.length;
  const isCurrentPasswordVisible =
    tab === 'signin'
      ? showPassword
      : tab === 'reset-password'
      ? (showNewPassword || showConfirmNewPassword)
      : showPassword;
  const shouldLookAway =
    (activePasswordLength > 0 && isCurrentPasswordVisible) ||
    (tab === 'reset-password' && (isResetPasswordFocused || isCurrentPasswordVisible));

  useEffect(() => {
    if (shouldLookAway) {
      const schedulePeek = () => {
        const peekInterval = setTimeout(() => {
          setIsPurplePeeking(true);
          setTimeout(() => {
            setIsPurplePeeking(false);
          }, 800);
        }, Math.random() * 3000 + 2000);
        return peekInterval;
      };

      const firstPeek = schedulePeek();
      return () => clearTimeout(firstPeek);
    } else {
      setIsPurplePeeking(false);
    }
  }, [shouldLookAway]);

  const calculatePosition = (ref: React.RefObject<HTMLDivElement | null>) => {
    if (!ref.current) return { faceX: 0, faceY: 0, bodySkew: 0 };

    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 3;

    const deltaX = mouseX - centerX;
    const deltaY = mouseY - centerY;

    const faceX = Math.max(-15, Math.min(15, deltaX / 20));
    const faceY = Math.max(-10, Math.min(10, deltaY / 30));

    const bodySkew = Math.max(-6, Math.min(6, -deltaX / 120));

    return { faceX, faceY, bodySkew };
  };

  const purplePos = calculatePosition(purpleRef);
  const blackPos = calculatePosition(blackRef);
  const yellowPos = calculatePosition(yellowRef);
  const orangePos = calculatePosition(orangeRef);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setShowResendPrompt(false);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your college email address.");
      return;
    }

    if (isSupabaseConfigured && !cleanEmail.includes('@')) {
      setError("Please enter a valid college email address (e.g. name@college.edu). USN cannot be used for password sign-in.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(cleanEmail, password);
      if (!result.success) {
        setError(result.error || "Authentication failed. Please verify credentials.");
        if (
          result.errorDetails?.code === 'email_not_confirmed' ||
          result.error?.toLowerCase().includes('email not confirmed')
        ) {
          setShowResendPrompt(true);
          setVerificationEmail(cleanEmail);
        }
        setIsLoading(false);
        return;
      }

      setSuccessMsg("Authentication verified. Loading academic workspace...");
      setTimeout(() => {
        onLoginSuccess();
        setIsLoading(false);
      }, 400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication error");
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setShowResendPrompt(false);

    const cleanFullName = regFullName.trim();
    const cleanDept = regDept.trim();
    const cleanEmail = regEmail.trim();
    const cleanUsn = regId.trim().toUpperCase();
    const cleanPhone = regPhone.trim();
    const semNumber = regSemester ? Number(regSemester) : undefined;
    const cleanSection = regSection.trim().toUpperCase() || undefined;

    if (!cleanFullName) {
      setError("Please enter your full name.");
      return;
    }
    if (!cleanUsn) {
      setError("Please enter your University Seat Number (USN).");
      return;
    }
    if (!/^[0-9A-Z]{3,25}$/.test(cleanUsn)) {
      setError("Invalid USN format. Must be 3 to 25 alphanumeric characters (e.g. 2JH22CS084).");
      return;
    }
    if (!cleanDept || cleanDept === 'Others') {
      setError("Please select or enter your department name.");
      return;
    }
    if (!cleanEmail) {
      setError("Please enter your academic email address.");
      return;
    }
    if (cleanPhone && !/^[0-9+\-\s]{7,20}$/.test(cleanPhone)) {
      setError("Invalid mobile number format (at least 7 digits).");
      return;
    }
    if (regPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!agreeTerms) {
      setError("Please accept the Academio Academic Code of Conduct.");
      return;
    }

    setIsLoading(true);
    try {
      const result = await register(cleanEmail, regPassword, cleanFullName, cleanDept, cleanUsn, {
        phone: cleanPhone,
        semester: semNumber,
        section: cleanSection,
        college: 'Institution',
      });
      if (!result.success) {
        setError(result.error || "Account creation failed.");
        setIsLoading(false);
        return;
      }

      if (result.requiresEmailConfirmation) {
        setVerificationEmail(cleanEmail);
        setEmail(cleanEmail);
        setPassword("");
        setTab("verify-email");
        setResendCooldown(60);
        setSuccessMsg(
          `Confirmation email sent to ${cleanEmail}. Please check your inbox and click the verification link.`
        );
        setIsLoading(false);
        return;
      }

      setSuccessMsg(`Welcome to Academio, ${cleanFullName}! Student account successfully created.`);
      setTimeout(() => {
        onLoginSuccess();
        setIsLoading(false);
      }, 400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration error");
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (verificationEmail || email).trim();
    if (!targetEmail) {
      setError("Please provide an email address to resend confirmation.");
      return;
    }

    setIsResending(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await resendVerification(targetEmail);
      if (res.success) {
        setSuccessMsg(`Confirmation email resent to ${targetEmail}! Please check your inbox and spam folder.`);
        setResendCooldown(60);
      } else {
        setError(res.error || "Failed to resend confirmation email.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error resending confirmation.");
    } finally {
      setIsResending(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const cleanEmail = forgotEmail.trim();
    if (!cleanEmail) {
      setError("Please enter your college email address.");
      return;
    }
    if (!cleanEmail.includes("@")) {
      setError("Please enter a valid email address (e.g. name@college.edu).");
      return;
    }

    setIsSendingReset(true);
    try {
      const res = await requestPasswordReset(cleanEmail);
      if (!res.success) {
        setError(res.error || "Failed to send password recovery email.");
      } else {
        setSuccessMsg(
          `Password recovery email sent to ${cleanEmail}. Please check your inbox and click the reset link.`
        );
        setForgotCooldown(60);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error sending recovery email.");
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    const strengthError = validateStrongPassword(newPassword);
    if (strengthError) {
      setError(strengthError);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match. Please re-enter.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const res = await updatePassword(newPassword);
      if (!res.success) {
        setError(res.error || "Failed to update password.");
        setIsUpdatingPassword(false);
        return;
      }

      setSuccessMsg("Password updated successfully! Welcome back to Academio.");
      setNewPassword("");
      setConfirmNewPassword("");
      setTimeout(() => {
        setIsUpdatingPassword(false);
        onLoginSuccess();
      }, 500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error updating password.");
      setIsUpdatingPassword(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#FDFDFD]">
      {/* Left Animated Characters Stage */}
      <div className="relative hidden lg:flex flex-col justify-between bg-black p-12 text-white overflow-hidden select-none">
        <div className="relative z-20">
          <div className="flex items-center gap-2.5 text-lg font-black tracking-tight">
            <div className="size-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Sparkles className="size-4 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight">Academio</span>
            <span className="text-[10px] font-semibold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-800/40 ml-1">
              Your Academic Hub
            </span>
          </div>
        </div>

        <div className="relative z-20 flex items-end justify-center h-[520px]">
          {/* Cartoon Characters */}
          <div className="relative" style={{ width: '550px', height: '420px' }}>
            {/* Purple tall rectangle character */}
            <div 
              ref={purpleRef}
              className="absolute bottom-0 transition-all duration-700 ease-in-out"
              style={{
                left: '70px',
                width: '180px',
                height: (isTyping || (activePasswordLength > 0 && !isCurrentPasswordVisible)) ? '440px' : '400px',
                backgroundColor: '#6C3FF5',
                borderRadius: '40px 40px 0 0',
                zIndex: 1,
                transform: shouldLookAway
                  ? `skewX(0deg)`
                  : (isTyping || (activePasswordLength > 0 && !isCurrentPasswordVisible))
                    ? `skewX(${(purplePos.bodySkew || 0) - 12}deg) translateX(40px)` 
                    : `skewX(${purplePos.bodySkew || 0}deg)`,
                transformOrigin: 'bottom center',
              }}
            >
              <div 
                className="absolute flex gap-8 transition-all duration-700 ease-in-out"
                style={{
                  left: shouldLookAway ? `20px` : isLookingAtEachOther ? `55px` : `${45 + purplePos.faceX}px`,
                  top: shouldLookAway ? `35px` : isLookingAtEachOther ? `65px` : `${40 + purplePos.faceY}px`,
                }}
              >
                <EyeBall 
                  size={18} 
                  pupilSize={7} 
                  maxDistance={5} 
                  eyeColor="white" 
                  pupilColor="#2D2D2D" 
                  isBlinking={isPurpleBlinking}
                  forceLookX={shouldLookAway ? (isPurplePeeking ? 4 : -4) : isLookingAtEachOther ? 3 : undefined}
                  forceLookY={shouldLookAway ? (isPurplePeeking ? 5 : -4) : isLookingAtEachOther ? 4 : undefined}
                />
                <EyeBall 
                  size={18} 
                  pupilSize={7} 
                  maxDistance={5} 
                  eyeColor="white" 
                  pupilColor="#2D2D2D" 
                  isBlinking={isPurpleBlinking}
                  forceLookX={shouldLookAway ? (isPurplePeeking ? 4 : -4) : isLookingAtEachOther ? 3 : undefined}
                  forceLookY={shouldLookAway ? (isPurplePeeking ? 5 : -4) : isLookingAtEachOther ? 4 : undefined}
                />
              </div>
            </div>

            {/* Black tall rectangle character */}
            <div 
              ref={blackRef}
              className="absolute bottom-0 transition-all duration-700 ease-in-out"
              style={{
                left: '240px',
                width: '120px',
                height: '310px',
                backgroundColor: '#2D2D2D',
                borderRadius: '30px 30px 0 0',
                zIndex: 2,
                transform: shouldLookAway
                  ? `skewX(0deg)`
                  : isLookingAtEachOther
                    ? `skewX(${(blackPos.bodySkew || 0) * 1.5 + 10}deg) translateX(20px)`
                    : (isTyping || (activePasswordLength > 0 && !isCurrentPasswordVisible))
                      ? `skewX(${(blackPos.bodySkew || 0) * 1.5}deg)` 
                      : `skewX(${blackPos.bodySkew || 0}deg)`,
                transformOrigin: 'bottom center',
              }}
            >
              <div 
                className="absolute flex gap-6 transition-all duration-700 ease-in-out"
                style={{
                  left: shouldLookAway ? `10px` : isLookingAtEachOther ? `32px` : `${26 + blackPos.faceX}px`,
                  top: shouldLookAway ? `28px` : isLookingAtEachOther ? `12px` : `${32 + blackPos.faceY}px`,
                }}
              >
                <EyeBall 
                  size={16} 
                  pupilSize={6} 
                  maxDistance={4} 
                  eyeColor="white" 
                  pupilColor="#2D2D2D" 
                  isBlinking={isBlackBlinking}
                  forceLookX={shouldLookAway ? -4 : isLookingAtEachOther ? 0 : undefined}
                  forceLookY={shouldLookAway ? -4 : isLookingAtEachOther ? -4 : undefined}
                />
                <EyeBall 
                  size={16} 
                  pupilSize={6} 
                  maxDistance={4} 
                  eyeColor="white" 
                  pupilColor="#2D2D2D" 
                  isBlinking={isBlackBlinking}
                  forceLookX={shouldLookAway ? -4 : isLookingAtEachOther ? 0 : undefined}
                  forceLookY={shouldLookAway ? -4 : isLookingAtEachOther ? -4 : undefined}
                />
              </div>
            </div>

            {/* Orange semi-circle character */}
            <div 
              ref={orangeRef}
              className="absolute bottom-0 transition-all duration-700 ease-in-out"
              style={{
                left: '0px',
                width: '240px',
                height: '200px',
                zIndex: 3,
                backgroundColor: '#FF9B6B',
                borderRadius: '120px 120px 0 0',
                transform: shouldLookAway ? `skewX(0deg)` : `skewX(${orangePos.bodySkew || 0}deg)`,
                transformOrigin: 'bottom center',
              }}
            >
              <div 
                className="absolute flex gap-8 transition-all duration-200 ease-out"
                style={{
                  left: shouldLookAway ? `50px` : `${82 + (orangePos.faceX || 0)}px`,
                  top: shouldLookAway ? `85px` : `${90 + (orangePos.faceY || 0)}px`,
                }}
              >
                <Pupil size={12} maxDistance={5} pupilColor="#2D2D2D" forceLookX={shouldLookAway ? -5 : undefined} forceLookY={shouldLookAway ? -4 : undefined} />
                <Pupil size={12} maxDistance={5} pupilColor="#2D2D2D" forceLookX={shouldLookAway ? -5 : undefined} forceLookY={shouldLookAway ? -4 : undefined} />
              </div>
            </div>

            {/* Yellow tall rectangle character */}
            <div 
              ref={yellowRef}
              className="absolute bottom-0 transition-all duration-700 ease-in-out"
              style={{
                left: '310px',
                width: '140px',
                height: '230px',
                backgroundColor: '#E8D754',
                borderRadius: '70px 70px 0 0',
                zIndex: 4,
                transform: shouldLookAway ? `skewX(0deg)` : `skewX(${yellowPos.bodySkew || 0}deg)`,
                transformOrigin: 'bottom center',
              }}
            >
              <div 
                className="absolute flex gap-6 transition-all duration-200 ease-out"
                style={{
                  left: shouldLookAway ? `20px` : `${52 + (yellowPos.faceX || 0)}px`,
                  top: shouldLookAway ? `35px` : `${40 + (yellowPos.faceY || 0)}px`,
                }}
              >
                <Pupil size={12} maxDistance={5} pupilColor="#2D2D2D" forceLookX={shouldLookAway ? -5 : undefined} forceLookY={shouldLookAway ? -4 : undefined} />
                <Pupil size={12} maxDistance={5} pupilColor="#2D2D2D" forceLookX={shouldLookAway ? -5 : undefined} forceLookY={shouldLookAway ? -4 : undefined} />
              </div>
              <div 
                className="absolute w-20 h-[4px] bg-[#2D2D2D] rounded-full transition-all duration-200 ease-out"
                style={{
                  left: shouldLookAway ? `10px` : `${40 + (yellowPos.faceX || 0)}px`,
                  top: shouldLookAway ? `88px` : `${88 + (yellowPos.faceY || 0)}px`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="relative z-20 flex items-center justify-between text-xs font-bold text-white/40 uppercase tracking-widest">
          <div className="flex items-center gap-6">
            <span>Academic ERP System</span>
            <span>Integrated Portal</span>
          </div>
          <span>Academio v2.4</span>
        </div>
      </div>

      {/* Right Login / Register Section */}
      <div className="flex items-center justify-center px-4 py-8 sm:p-10 w-full min-w-0 overflow-y-auto max-h-screen">
        <div className="w-full max-w-[440px] my-auto">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-black transition-colors"
            >
              <ArrowLeft size={14} /> Back to Overview
            </button>
          )}

          {/* Mobile Brand Banner */}
          <div className="flex lg:hidden items-center justify-center gap-2 mb-4">
            <div className="size-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-md shadow-blue-500/20 text-white">
              <Sparkles className="size-4" />
            </div>
            <span className="font-black text-2xl tracking-tight text-black">Academio</span>
          </div>

          {/* Heading */}
          <div className="text-center mb-6">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-black">
              {tab === 'verify-email'
                ? 'Check your inbox'
                : tab === 'forgot-password'
                ? 'Reset your password'
                : tab === 'reset-password'
                ? 'Set new password'
                : tab === 'signin'
                ? 'Welcome back!'
                : 'Create your account'}
            </h1>
            <p className="text-gray-400 font-bold uppercase tracking-wider text-[10px] mt-1">
              Academio • Your Academic Hub
            </p>
          </div>

          {/* Animated Tab Switcher */}
          <div className="bg-gray-100 p-1 rounded-xl flex items-center mb-6">
            {!mustChangePassword && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'reset-password') {
                      setIsPasswordRecovery(false);
                      setPasswordSetupMode(null);
                    }
                    clearAuthCallbackError();
                    setTab('signin');
                    setError('');
                    setSuccessMsg('');
                    setShowResendPrompt(false);
                  }}
                  className={cn(
                    "flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5",
                    tab === 'signin' 
                      ? "bg-white text-black shadow-xs" 
                      : "text-gray-500 hover:text-black"
                  )}
                >
                  <LogIn size={14} />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (tab === 'reset-password') {
                      setIsPasswordRecovery(false);
                    }
                    setTab('register');
                    setError('');
                    setSuccessMsg('');
                    setShowResendPrompt(false);
                  }}
                  className={cn(
                    "flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5",
                    tab === 'register' 
                      ? "bg-white text-black shadow-xs" 
                      : "text-gray-500 hover:text-black"
                  )}
                >
                  <UserPlus size={14} />
                  <span>Register</span>
                </button>
              </>
            )}
            {tab === 'verify-email' && (
              <button
                type="button"
                className="flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 bg-blue-600 text-white shadow-xs"
              >
                <Mail size={14} />
                <span>Verify Email</span>
              </button>
            )}
            {tab === 'forgot-password' && (
              <button
                type="button"
                className="flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 bg-blue-600 text-white shadow-xs"
              >
                <KeyRound size={14} />
                <span>Forgot Key</span>
              </button>
            )}
            {tab === 'reset-password' && (
              <button
                type="button"
                className="flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 bg-blue-600 text-white shadow-xs"
              >
                <Lock size={14} />
                <span>New Password</span>
              </button>
            )}
          </div>

          {/* Feedback messages */}
          {error && (
            <div className="mb-4 p-3 text-xs font-bold text-rose-600 bg-rose-50 rounded-xl border border-rose-100 flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">
                <span>{error}</span>
                {showResendPrompt && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('verify-email');
                      setError('');
                      setSuccessMsg('');
                      setShowResendPrompt(false);
                    }}
                    className="mt-2 text-xs font-bold text-blue-600 hover:underline block cursor-pointer"
                  >
                    Open Email Verification Screen &rarr;
                  </button>
                )}
                {authCallbackError && tab !== 'forgot-password' && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthCallbackError();
                      setTab('forgot-password');
                      setError('');
                      setSuccessMsg('');
                    }}
                    className="mt-2 text-xs font-bold text-blue-600 hover:underline block cursor-pointer"
                  >
                    Request a New Password Reset Link &rarr;
                  </button>
                )}
              </div>
            </div>
          )}
          {successMsg && (
            <div className="mb-4 p-3 text-xs font-bold text-emerald-600 bg-emerald-50 rounded-xl border border-emerald-100 flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span className="leading-relaxed">{successMsg}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {tab === 'signin' ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                  College Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="name@college.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={() => setIsTyping(true)}
                  onBlur={() => setIsTyping(false)}
                  required
                  className="h-11 bg-gray-50 border-gray-200 rounded-xl px-3.5 font-medium text-sm focus:ring-black focus:border-black transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Password
                  </Label>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-xs text-blue-600 font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{showPassword ? "Hide" : "Peek"}</span>
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder={isSupabaseConfigured ? "Enter your password" : "••••••••"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    required
                    className="h-11 bg-gray-50 border-gray-200 rounded-xl px-3.5 pr-11 font-medium text-sm focus:ring-black focus:border-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox id="remember" className="rounded-md border-gray-300" defaultChecked />
                  <Label htmlFor="remember" className="text-xs font-medium text-gray-600 cursor-pointer">
                    Stay signed in
                  </Label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotEmail(email);
                    setError('');
                    setSuccessMsg('');
                    setShowResendPrompt(false);
                    setTab('forgot-password');
                  }}
                  className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <Button 
                type="submit" 
                className="w-full h-11 rounded-xl text-xs font-bold uppercase tracking-wider bg-black hover:bg-gray-800 text-white shadow-md transition-all active:scale-[0.99] mt-2" 
                disabled={isLoading}
              >
                {isLoading ? "Authenticating..." : "Sign In to Portal"}
              </Button>
            </form>
          ) : tab === 'register' ? (
            /* REGISTER FORM */
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
                    <GraduationCap size={15} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-900 leading-tight">Student Registration</p>
                    <p className="text-[10px] text-gray-500">Public portal signup creates a verified Student account</p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-white border border-blue-200 px-2 py-0.5 rounded-md">
                  Student
                </span>
              </div>

              <div className="space-y-1">
                <Label htmlFor="regFullName" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                  Full Name
                </Label>
                <Input
                  id="regFullName"
                  type="text"
                  placeholder="e.g. Rahul Sharma"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  onFocus={() => setIsTyping(true)}
                  onBlur={() => setIsTyping(false)}
                  required
                  className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 font-medium text-xs focus:ring-black focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="regId" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    USN (University Seat No.)
                  </Label>
                  <Input
                    id="regId"
                    type="text"
                    placeholder="e.g. 2JH22CS084"
                    value={regId}
                    onChange={(e) => setRegId(e.target.value)}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    required
                    className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 font-medium text-xs focus:ring-black focus:border-black"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="regDept" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Department
                  </Label>
                  <DepartmentSelectField
                    id="regDept"
                    value={regDept}
                    onChange={setRegDept}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    required
                    showChevron
                    selectClassName={cn(
                      "flex h-10 w-full appearance-none rounded-xl border border-gray-200 bg-gray-50 px-3 pr-8 font-medium text-xs focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-colors cursor-pointer truncate",
                      !regDept ? "text-gray-400" : "text-gray-900"
                    )}
                    inputClassName="flex h-10 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 font-medium text-xs text-gray-900 focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="regEmail" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    College Email Address
                  </Label>
                  <Input
                    id="regEmail"
                    type="email"
                    placeholder="name@college.edu"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    required
                    className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 font-medium text-xs focus:ring-black focus:border-black"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="regPhone" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Mobile Number
                  </Label>
                  <Input
                    id="regPhone"
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 font-mono text-xs focus:ring-black focus:border-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="regSemester" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Semester
                  </Label>
                  <select
                    id="regSemester"
                    value={regSemester}
                    onChange={(e) => setRegSemester(e.target.value)}
                    className="flex h-10 w-full appearance-none rounded-xl border border-gray-200 bg-gray-50 px-3 font-medium text-xs focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-colors cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                      <option key={sem} value={sem}>Semester {sem}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="regSection" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Section
                  </Label>
                  <select
                    id="regSection"
                    value={regSection}
                    onChange={(e) => setRegSection(e.target.value)}
                    className="flex h-10 w-full appearance-none rounded-xl border border-gray-200 bg-gray-50 px-3 font-medium text-xs focus:border-black focus:outline-none focus:ring-1 focus:ring-black transition-colors cursor-pointer"
                  >
                    {['A', 'B', 'C', 'D'].map((sec) => (
                      <option key={sec} value={sec}>Section {sec}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="regPassword" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="regPassword"
                      type={showPassword ? "text" : "password"}
                      placeholder="Min 6 chars"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      onFocus={() => setIsTyping(true)}
                      onBlur={() => setIsTyping(false)}
                      required
                      className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 pr-8 font-medium text-xs focus:ring-black focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black"
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="regConfirmPassword" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                    Confirm Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="regConfirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      onFocus={() => setIsTyping(true)}
                      onBlur={() => setIsTyping(false)}
                      required
                      className="h-10 bg-gray-50 border-gray-200 rounded-xl px-3 pr-8 font-medium text-xs focus:ring-black focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black"
                    >
                      {showConfirmPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <Checkbox 
                  id="agreeTerms" 
                  checked={agreeTerms} 
                  onCheckedChange={(checked) => setAgreeTerms(checked === true)}
                  className="rounded-md border-gray-300"
                />
                <Label htmlFor="agreeTerms" className="text-xs text-gray-600 cursor-pointer">
                  I agree to the <span className="font-semibold text-black">Academio Honor Code</span> & Policies
                </Label>
              </div>

              <Button 
                type="submit" 
                className="w-full h-11 rounded-xl text-xs font-bold uppercase tracking-wider bg-black hover:bg-gray-800 text-white shadow-md transition-all active:scale-[0.99] mt-2 flex items-center justify-center gap-2" 
                disabled={isLoading}
              >
                {isLoading ? "Creating Student Account..." : "Create Student Account"}
              </Button>
            </form>
          ) : tab === 'verify-email' ? (
            /* DEDICATED EMAIL VERIFICATION SCREEN */
            <div className="space-y-4 animate-in fade-in duration-300">
              <div className="p-5 rounded-2xl bg-gradient-to-b from-blue-50/80 to-indigo-50/40 border border-blue-100 text-center">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-md shadow-blue-500/20 mb-3">
                  <Mail size={24} />
                </div>
                <h3 className="text-base font-bold text-gray-900 tracking-tight">
                  Verify your College Email
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  We've sent a confirmation link to:
                </p>
                <div className="inline-block mt-2.5 px-3 py-1.5 bg-white border border-blue-200/90 rounded-lg text-xs font-bold text-blue-700 shadow-2xs break-all max-w-full">
                  {verificationEmail || email || "your registered email"}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2 text-xs text-gray-600">
                <div className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-blue-600 shrink-0 mt-0.5" />
                  <span>Open your email inbox and click the verification link to activate your student account.</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock size={15} className="text-amber-600 shrink-0 mt-0.5" />
                  <span>If you don't see the email after 2 minutes, be sure to check your <strong>Spam / Junk</strong> folder.</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <Button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={isResending || resendCooldown > 0}
                  className="w-full h-11 rounded-xl text-xs font-bold uppercase tracking-wider bg-black hover:bg-gray-800 text-white shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RefreshCw size={14} className={isResending ? "animate-spin" : ""} />
                  {isResending
                    ? "Resending..."
                    : resendCooldown > 0
                    ? `Resend available in ${resendCooldown}s`
                    : "Resend Confirmation Email"}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setEmail(verificationEmail || email);
                    setPassword("");
                    setError("");
                    setSuccessMsg("");
                    setShowResendPrompt(false);
                    setTab("signin");
                  }}
                  className="w-full py-2.5 text-xs font-semibold text-gray-600 hover:text-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft size={13} />
                  <span>Already confirmed? Back to Sign In</span>
                </button>
              </div>
            </div>
          ) : tab === 'forgot-password' ? (
            /* DEDICATED FORGOT PASSWORD SCREEN */
            <form onSubmit={handleForgotPassword} className="space-y-4 animate-in fade-in duration-300">
              <div className="p-5 rounded-2xl bg-gradient-to-b from-blue-50/80 to-indigo-50/40 border border-blue-100 text-center">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-md shadow-blue-500/20 mb-3">
                  <KeyRound size={24} />
                </div>
                <h3 className="text-base font-bold text-gray-900 tracking-tight">
                  Recover your Password
                </h3>
                <p className="text-xs text-gray-500 mt-1 max-w-[280px] mx-auto">
                  Enter your registered college email and we will send you a secure password recovery link.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="forgotEmail" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                  College Email Address
                </Label>
                <Input
                  id="forgotEmail"
                  type="email"
                  placeholder="name@college.edu"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  onFocus={() => setIsTyping(true)}
                  onBlur={() => setIsTyping(false)}
                  required
                  className="h-11 bg-gray-50 border-gray-200 rounded-xl px-3.5 font-medium text-sm focus:ring-black focus:border-black transition-all"
                />
              </div>

              <Button
                type="submit"
                disabled={isSendingReset || forgotCooldown > 0}
                className="w-full h-11 rounded-xl text-xs font-bold uppercase tracking-wider bg-black hover:bg-gray-800 text-white shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
              >
                {isSendingReset ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Sending Recovery Link...</span>
                  </>
                ) : forgotCooldown > 0 ? (
                  `Resend available in ${forgotCooldown}s`
                ) : (
                  "Send Recovery Link"
                )}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setError("");
                  setSuccessMsg("");
                  setTab("signin");
                }}
                className="w-full py-2.5 text-xs font-semibold text-gray-600 hover:text-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>Back to Sign In</span>
              </button>
            </form>
          ) : (
            /* DEDICATED SET NEW PASSWORD / INVITATION SETUP SCREEN */
            <form onSubmit={handleResetPassword} className="space-y-4 animate-in fade-in duration-300">
              <div className="p-4 rounded-2xl bg-gradient-to-b from-blue-50/80 to-indigo-50/40 border border-blue-100 text-center">
                <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-md shadow-blue-500/20 mb-2">
                  <Lock size={22} />
                </div>
                <h3 className="text-base font-bold text-gray-900 tracking-tight">
                  {mustChangePassword
                    ? 'First-Login Password Change'
                    : passwordSetupMode === 'invite'
                    ? 'Complete Account Setup'
                    : 'Set New Password'}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {mustChangePassword
                    ? 'For security, replace your temporary password before accessing your Academio workspace.'
                    : passwordSetupMode === 'invite'
                    ? 'Create a password for your invited Academio account to sign in.'
                    : 'Choose a new strong password for your Academio account.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="newPassword" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                  New Password
                </Label>
                <div className="relative">
                  <Input
                    id="newPassword"
                    type={showNewPassword ? "text" : "password"}
                    placeholder="Minimum 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    onFocus={() => {
                      setIsTyping(true);
                      setIsResetPasswordFocused(true);
                    }}
                    onBlur={() => {
                      setIsTyping(false);
                      setIsResetPasswordFocused(false);
                    }}
                    required
                    className="h-11 bg-gray-50 border-gray-200 rounded-xl px-3.5 pr-11 font-medium text-sm focus:ring-black focus:border-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmNewPassword" className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                  Confirm New Password
                </Label>
                <div className="relative">
                  <Input
                    id="confirmNewPassword"
                    type={showConfirmNewPassword ? "text" : "password"}
                    placeholder="Re-enter new password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    onFocus={() => {
                      setIsTyping(true);
                      setIsResetPasswordFocused(true);
                    }}
                    onBlur={() => {
                      setIsTyping(false);
                      setIsResetPasswordFocused(false);
                    }}
                    required
                    className="h-11 bg-gray-50 border-gray-200 rounded-xl px-3.5 pr-11 font-medium text-sm focus:ring-black focus:border-black transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                    aria-label={showConfirmNewPassword ? "Hide confirm new password" : "Show confirm new password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black transition-colors cursor-pointer"
                  >
                    {showConfirmNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-[11px] text-gray-500 space-y-1">
                <p className="font-semibold text-gray-700">Password requirements:</p>
                <p>• At least 8 characters long</p>
                <p>• Include uppercase, lowercase, a number, and a special character</p>
              </div>

              <Button
                type="submit"
                disabled={isUpdatingPassword}
                className="w-full h-11 rounded-xl text-xs font-bold uppercase tracking-wider bg-black hover:bg-gray-800 text-white shadow-md transition-all active:scale-[0.99] flex items-center justify-center gap-2 mt-2"
              >
                {isUpdatingPassword ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  passwordSetupMode === 'invite' ? "Set Password & Continue" : "Update Password & Continue"
                )}
              </Button>

              <button
                type="button"
                onClick={async () => {
                  if (mustChangePassword) {
                    await logout();
                  } else {
                    setIsPasswordRecovery(false);
                    setPasswordSetupMode(null);
                  }
                  clearAuthCallbackError();
                  setError("");
                  setSuccessMsg("");
                  setTab("signin");
                }}
                className="w-full py-2.5 text-xs font-semibold text-gray-600 hover:text-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={13} />
                <span>{mustChangePassword ? 'Sign Out & Switch Account' : 'Cancel & Back to Sign In'}</span>
              </button>
            </form>
          )}

          {/* Quick 1-Click Role Preview (Only available in Demo mode on Sign In tab) */}
          {tab === 'signin' && !isSupabaseConfigured && (
            <div className="mt-6 pt-4 border-t border-gray-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">
                  1-Click Demo Role Preview
                </span>
                <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  Instant Access
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentRole('admin');
                    onLoginSuccess();
                  }}
                  className="p-2.5 rounded-xl border border-gray-200 hover:border-black hover:bg-gray-50 text-left transition-all group"
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-900">
                    <Shield size={14} className="text-purple-600" />
                    <span>Admin</span>
                  </div>
                  <p className="text-[10px] text-gray-500 font-medium truncate mt-0.5">Platform Owner (Me)</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentRole('class_teacher');
                    onLoginSuccess();
                  }}
                  className="p-2.5 rounded-xl border border-gray-200 hover:border-black hover:bg-gray-50 text-left transition-all group"
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-900">
                    <UserCheck size={14} className="text-blue-600" />
                    <span>Class Teacher</span>
                  </div>
                  <p className="text-[10px] text-gray-500 font-medium truncate mt-0.5">Dr. K. Srinivas (5th A)</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentRole('teacher');
                    onLoginSuccess();
                  }}
                  className="p-2.5 rounded-xl border border-gray-200 hover:border-black hover:bg-gray-50 text-left transition-all group"
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-900">
                    <BookOpen size={14} className="text-emerald-600" />
                    <span>Subject Teacher</span>
                  </div>
                  <p className="text-[10px] text-gray-500 font-medium truncate mt-0.5">Prof. Ananya (Networks)</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCurrentRole('student');
                    onLoginSuccess();
                  }}
                  className="p-2.5 rounded-xl border border-gray-200 hover:border-black hover:bg-gray-50 text-left transition-all group"
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-gray-900">
                    <GraduationCap size={14} className="text-amber-600" />
                    <span>Student</span>
                  </div>
                  <p className="text-[10px] text-gray-500 font-medium truncate mt-0.5">Rahul (2JH22CS084)</p>
                </button>
              </div>
            </div>
          )}

          <div className="text-center text-[10px] font-bold text-gray-400 mt-5 uppercase tracking-wide">
            Academio — Academic ERP
          </div>
        </div>
      </div>
    </div>
  );
}

// Alias export for compatibility
export { AnimatedLoginPage as LoginSignupPage };
