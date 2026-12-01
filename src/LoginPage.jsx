import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import {
  signInWithPopup,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  signOut,
} from "firebase/auth";

import {
  ArrowUpRight,

  LockKeyhole,
  Sparkles,
  Users,
  Zap,
  Rocket,
} from "lucide-react";

import { auth, googleProvider } from "./firebase";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";

const BRIDGE_LOGO =
  "https://mcusercontent.com/2ead8cf9844eae73676cdedb6/images/5c553236-b34b-a985-35dd-24d9bba8f0a1.png";

  const API_BASE =
    import.meta.env.VITE_API_BASE ||
    "https://bridgeaz-recommendations-server.vercel.app";

  const saveLoginActivity = async (user) => {
    try {
      if (!user) return;

      const idToken = await user.getIdToken();

      const response = await fetch(`${API_BASE}/api/auth/login-activity`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        console.error("Login activity save failed:", data);
        return;
      }

      console.log("Login activity saved:", data);
    } catch (error) {
      console.error("Login activity error:", error);
    }
  };

const LOGIN_PERKS = [
  {
    icon: Users,
    title: "Your people",
    text: "Return to the people, connections, and community around you.",
  },
  {
    icon: Zap,
    title: "Your recommendations",
    text: "See events, resources, opportunities, and discoveries selected for you.",
  },
  {
    icon: Rocket,
    title: "Your Bridge",
    text: "Continue your personalized Bridge experience exactly where you left off.",
  },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState("");
  const [emailSent, setEmailSent] = useState(false);

  /* EMAIL + PASSWORD AUTHENTICATION */
  const [passwordSetupSent, setPasswordSetupSent] = useState(false);
  const [passwordSetupVerified, setPasswordSetupVerified] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMode, setPasswordMode] = useState("signin");
  const [showPassword, setShowPassword] = useState(false);

  const navigate = useNavigate();

  /* =====================================================
     EXISTING EMAIL LINK LOGIN
     DO NOT CHANGE
  ===================================================== */

  useEffect(() => {
    const finishEmailLogin = async () => {
      if (!isSignInWithEmailLink(auth, window.location.href)) return;

      let savedEmail = window.localStorage.getItem("bridgeEmailForSignIn");

      if (!savedEmail) {
        savedEmail = window.prompt("Please confirm your email address");
      }

      if (!savedEmail) return;

      try {
        setLoading("email");

        const result = await signInWithEmailLink(
          auth,
          savedEmail,
          window.location.href,
        );

        window.localStorage.removeItem("bridgeEmailForSignIn");

        console.log("Logged in:", result.user);

        // Identify whether this is a password-setup email link.
        const currentUrl = new URL(window.location.href);
        const continueUrl = currentUrl.searchParams.get("continueUrl");

        let isPasswordSetup = false;

        if (continueUrl) {
          try {
            const destination = new URL(continueUrl);

            isPasswordSetup =
              destination.searchParams.get("purpose") === "password-setup";
          } catch (error) {
            console.error("Invalid email link destination:", error);
          }
        }

        // Also support a direct password-setup URL.
        if (currentUrl.searchParams.get("purpose") === "password-setup") {
          isPasswordSetup = true;
        }

    if (isPasswordSetup) {
      // Refresh Firebase account information.
      await result.user.reload();

      // Check whether this Firebase account already has a password.
      const alreadyHasPassword = result.user.providerData.some(
        (provider) => provider.providerId === "password",
      );

      if (alreadyHasPassword) {
        // Do not allow Create Password to replace an existing password.
        setPasswordSetupVerified(false);
        setPasswordSetupSent(false);
        setPasswordMode("signin");
        setPassword("");
        setConfirmPassword("");

        await signOut(auth);

        toast.error(
          "This account already has a password. Please sign in or use Forgot Password.",
        );

        return;
      }

      // No existing password: continue password setup.
      setPasswordSetupVerified(true);
      setPasswordSetupSent(false);
      setPasswordMode("signup");

      toast.success("Email verified! Now create your password.");
    } else {
      // EXISTING MAGIC LINK BEHAVIOR — UNCHANGED
      await saveLoginActivity(result.user);

      toast.success("Welcome to BridgeAZ!");

      navigate("/");
    }
      } catch (error) {
        console.error(error);

        toast.error(error.message || "Unable to sign in.");
      } finally {
        setLoading("");
      }
    };

    finishEmailLogin();
  }, []);

  /* =====================================================
     EXISTING EMAIL LOGIN
     DO NOT CHANGE
  ===================================================== */

  const handleEmailLogin = async (e) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error("Enter your email address.");
      return;
    }

    try {
      setLoading("email");

      const actionCodeSettings = {
        url: `${window.location.origin}/login`,
        handleCodeInApp: true,
      };

      await sendSignInLinkToEmail(auth, email.trim(), actionCodeSettings);

      window.localStorage.setItem("bridgeEmailForSignIn", email.trim());

      setEmailSent(true);

      toast.success("Check your email for your Bridge sign-in link.");
    } catch (error) {
      console.error(error);

      toast.error(error.message || "Unable to send login link.");
    } finally {
      setLoading("");
    }
  };

  /* =====================================================
     EXISTING GOOGLE LOGIN
     DO NOT CHANGE
  ===================================================== */

  const handleGoogleLogin = async () => {
    try {
      setLoading("google");
      const result = await signInWithPopup(auth, googleProvider);

      console.log("Google user:", result.user);

      await saveLoginActivity(result.user);

      toast.success("Welcome to BridgeAZ!");

      navigate("/");
    } catch (error) {
      console.error(error);

      if (error?.code !== "auth/popup-closed-by-user") {
        toast.error(error.message || "Google sign-in failed.");
      }
    } finally {
      setLoading("");
    }
  };

  /* =====================================================
   EMAIL + PASSWORD LOGIN
   NEW — EXISTING GOOGLE AND MAGIC LINK UNCHANGED
===================================================== */

  const handlePasswordLogin = async (e) => {
    e.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      toast.error("Please enter your email and password.");
      return;
    }

    try {
      setLoading("password");

      const result = await signInWithEmailAndPassword(
        auth,
        cleanEmail,
        password,
      );

      await result.user.reload();

      if (!auth.currentUser?.emailVerified) {
        await signOut(auth);

        toast.error("Please verify your email address before signing in.");
        return;
      }

      const idToken = await result.user.getIdToken(true);

      const response = await fetch(`${API_BASE}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        await signOut(auth);
        toast.error("Unable to verify your BridgeAZ account.");
        return;
      }

      if (!data.memberFound) {
        await signOut(auth);
        toast.error("No BridgeAZ member profile was found for this account.");
        return;
      }

      await saveLoginActivity(result.user);

      toast.success("Welcome back to BridgeAZ!");

      navigate("/");
    } catch (error) {
      console.error("Password login error:", error);

      toast.error("Unable to sign in. Please check your email and password.");
    } finally {
      setLoading("");
    }
  };

  /* =====================================================
   FORGOT PASSWORD — FIREBASE PASSWORD RESET
===================================================== */

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      toast.error("Please enter your email address first.");
      return;
    }

    try {
      setLoading("forgot-password");

      await sendPasswordResetEmail(auth, cleanEmail, {
        url: `${window.location.origin}/login`,
      });

      toast.success(
        "If an account exists for this email, a password reset link will be sent.",
      );
    } catch (error) {
      console.error("Password reset error:", error);

      toast.error(
        "Unable to process your request right now. Please try again.",
      );
    } finally {
      setLoading("");
    }
  };

  /* =====================================================
   CREATE PASSWORD — SEND VERIFICATION LINK
   Existing Google and Magic Link remain unchanged
===================================================== */

  const handlePasswordSetupRequest = async (e) => {
    e.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      toast.error("Please enter your email address.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    try {
      setLoading("password-setup");

      const actionCodeSettings = {
        url: `${window.location.origin}/login?purpose=password-setup`,
        handleCodeInApp: true,
      };

      await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);

      window.localStorage.setItem("bridgeEmailForSignIn", cleanEmail);

      setPassword("");
      setConfirmPassword("");
      setPasswordSetupSent(true);

      toast.success("Check your email for your password setup link.");
    } catch (error) {
      console.error("Password setup email error:", error);

      toast.error(error.message || "Unable to send verification email.");
    } finally {
      setLoading("");
    }
  };

  /* =====================================================
   SAVE PASSWORD AFTER EMAIL VERIFICATION
===================================================== */

  const handleSaveNewPassword = async (e) => {
    e.preventDefault();

    if (!passwordSetupVerified || !auth.currentUser) {
      toast.error("Please verify your email first.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    try {
      setLoading("save-password");

      const user = auth.currentUser;

      await user.reload();

      if (!user.emailVerified) {
        toast.error("Your email has not been verified.");
        return;
      }

      // Prevent Create Password from replacing an existing password.
      const alreadyHasPassword = user.providerData.some(
        (provider) => provider.providerId === "password",
      );

      if (alreadyHasPassword) {
        setPasswordSetupVerified(false);
        setPasswordMode("signin");
        setPassword("");
        setConfirmPassword("");

        toast.error(
          "You already have a password. Please sign in or use Forgot Password.",
        );

        return;
      }

      // Save password on the existing Firebase account.
      await updatePassword(user, password);

      setPassword("");
      setConfirmPassword("");

      toast.success("Your password has been created successfully!");

      // We will connect member verification and redirect
      // after completing the password setup interface.
    } catch (error) {
      console.error("Password creation error:", error);

      if (error?.code === "auth/requires-recent-login") {
        toast.error("Please verify your email again to continue.");
      } else {
        toast.error(error.message || "Unable to create password.");
      }
    } finally {
      setLoading("");
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#F6F8FC] font-[Inter] text-[#071A4A] antialiased">
      {/* =====================================================
          SAME BRIDGE CLOUD / SKY EFFECT
      ===================================================== */}

      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        {/* base */}

        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(
                circle at 20% 15%,
                #0A4BA818 0%,
                transparent 32%
              ),
              radial-gradient(
                circle at 85% 20%,
                #071A4A16 0%,
                transparent 34%
              ),
              linear-gradient(
                180deg,
                #ffffff 0%,
                #F5F7FA 45%,
                #ffffff 100%
              )
            `,
          }}
        />

        {/* left cloud */}

        <motion.div
          animate={{
            x: ["-12%", "8%", "-12%"],
            y: [0, -28, 0],
            scale: [1, 1.08, 1],
          }}
          transition={{
            repeat: Infinity,
            duration: 24,
            ease: "easeInOut",
          }}
          className="absolute left-[-8%] top-[10%] h-[520px] w-[760px] rounded-full"
          style={{
            background: `
              radial-gradient(
                circle at 35% 40%,
                rgba(255,255,255,0.95),
                transparent 38%
              ),
              radial-gradient(
                circle at 60% 45%,
                rgba(10,75,168,0.12),
                transparent 42%
              ),
              radial-gradient(
                circle at 45% 70%,
                rgba(255,255,255,0.8),
                transparent 48%
              )
            `,
            filter: "blur(55px)",
            opacity: 0.85,
          }}
        />

        {/* right atmosphere */}

        <motion.div
          animate={{
            x: ["8%", "-8%", "8%"],
            y: [0, 35, 0],
            scale: [1, 1.12, 1],
          }}
          transition={{
            repeat: Infinity,
            duration: 28,
            ease: "easeInOut",
          }}
          className="absolute right-[-12%] top-[18%] h-[620px] w-[780px] rounded-full"
          style={{
            background: `
              radial-gradient(
                circle at 40% 40%,
                rgba(7,26,74,0.12),
                transparent 38%
              ),
              radial-gradient(
                circle at 65% 55%,
                rgba(255,255,255,0.85),
                transparent 44%
              ),
              radial-gradient(
                circle at 35% 70%,
                rgba(10,75,168,0.09),
                transparent 50%
              )
            `,
            filter: "blur(70px)",
            opacity: 0.75,
          }}
        />

        {/* lower clouds */}

        <motion.div
          animate={{
            y: [0, -18, 0],
            opacity: [0.65, 0.9, 0.65],
          }}
          transition={{
            repeat: Infinity,
            duration: 18,
            ease: "easeInOut",
          }}
          className="absolute -bottom-[180px] left-[-10%] h-[420px] w-[120%]"
          style={{
            background: `
              radial-gradient(
                ellipse at 20% 40%,
                rgba(255,255,255,0.95),
                transparent 45%
              ),
              radial-gradient(
                ellipse at 50% 30%,
                rgba(255,255,255,0.9),
                transparent 48%
              ),
              radial-gradient(
                ellipse at 80% 45%,
                rgba(255,255,255,0.95),
                transparent 45%
              )
            `,
            filter: "blur(45px)",
          }}
        />

        {/* soft blue light */}

        <motion.div
          animate={{
            x: [0, 35, 0],
            y: [0, -20, 0],
          }}
          transition={{
            duration: 20,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute left-[15%] top-[30%] h-[350px] w-[350px] rounded-full bg-blue-300/10 blur-[100px]"
        />

        {/* subtle Bridge dots */}

        <div
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(7,26,74,0.20) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      {/* =====================================================
          HEADER
      ===================================================== */}

      <header className="relative z-30">
        <div className="mx-auto flex max-w-[1360px] items-center px-5 py-5 sm:px-8 lg:px-12">
          <motion.button
            type="button"
            onClick={() => navigate("/")}
            whileHover={{
              scale: 1.03,
            }}
            whileTap={{
              scale: 0.98,
            }}
            className="cursor-pointer"
          >
            <img
              src={BRIDGE_LOGO}
              alt="Bridge"
              className="h-[52px] w-auto object-contain"
            />
          </motion.button>
        </div>
      </header>

      {/* =====================================================
          MAIN
      ===================================================== */}

      <div
        className="
          relative
          z-20
          mx-auto
          flex
          min-h-[calc(100vh-95px)]
          max-w-[1320px]
          flex-col
          gap-10
          px-5
          pb-14
          pt-4
          sm:px-8
          lg:flex-row
          lg:items-center
          lg:gap-16
          lg:px-12
        "
      >
        {/* =====================================================
            LEFT SIDE
        ===================================================== */}

        <div className="flex flex-1 flex-col justify-center lg:max-w-[500px]">
          <motion.div
            initial={{
              opacity: 0,
              y: 30,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.8,
            }}
          >
            <div
              className="
                inline-flex
                items-center
                gap-2
                rounded-full
                border
                border-blue-100
                bg-white/65
                px-4
                py-2
                text-[11px]
                font-black
                uppercase
                tracking-[0.22em]
                text-[#0A4BA8]
                shadow-sm
                backdrop-blur-xl
              "
            >
              <Sparkles size={13} />
              Welcome to Bridge
            </div>

            <h1
              className="
                mt-6
                text-[45px]
                font-semibold
                leading-[1.02]
                tracking-[-0.04em]
                text-[#071A4A]
                sm:text-[58px]
                lg:text-[68px]
              "
              style={{
                fontFamily: '"Playfair Display", Georgia, serif',
              }}
            >
              Your community.
              <br />
              Your interests.
              <br />
              <span className="relative inline-block text-[#0A67C8]">
                Your Bridge.
                <motion.span
                  initial={{
                    scaleX: 0,
                  }}
                  animate={{
                    scaleX: 1,
                  }}
                  transition={{
                    delay: 0.7,
                    duration: 0.8,
                  }}
                  className="absolute -bottom-1 left-0 h-[3px] w-full origin-left rounded-full bg-gradient-to-r from-[#0A4BA8] to-[#61B9FF]"
                />
              </span>
            </h1>

            <p className="mt-5 max-w-[420px] text-[16px] font-medium leading-7 text-slate-600">
              Sign in to continue discovering the people, opportunities,
              resources, and local connections Bridge has selected for you.
            </p>
          </motion.div>

          {/* =====================================================
              LOGIN VALUE CARDS
          ===================================================== */}

          <div className="mt-9 hidden space-y-3 lg:block">
            {LOGIN_PERKS.map((perk, index) => {
              const Icon = perk.icon;

              return (
                <motion.div
                  key={perk.title}
                  initial={{
                    opacity: 0,
                    x: -25,
                  }}
                  animate={{
                    opacity: 1,
                    x: 0,
                  }}
                  transition={{
                    delay: 0.4 + index * 0.12,
                    duration: 0.55,
                  }}
                  whileHover={{
                    x: 5,
                  }}
                  className="
                    group
                    flex
                    items-start
                    gap-4
                    rounded-[20px]
                    border
                    border-white/80
                    bg-white/60
                    p-4
                    shadow-[0_12px_35px_rgba(7,26,74,0.07)]
                    backdrop-blur-xl
                    transition
                    hover:bg-white/80
                  "
                >
                  <div
                    className="
                      flex
                      h-11
                      w-11
                      shrink-0
                      items-center
                      justify-center
                      rounded-[14px]
                      bg-gradient-to-br
                      from-[#071A4A]
                      to-[#0A5FC0]
                      text-white
                      shadow-lg
                    "
                  >
                    <Icon size={18} />
                  </div>

                  <div>
                    <div className="text-[15px] font-black text-[#071A4A]">
                      {perk.title}
                    </div>

                    <p className="mt-1 text-[13px] font-medium leading-5 text-slate-500">
                      {perk.text}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* =====================================================
            LOGIN CARD
        ===================================================== */}

        <motion.div
          initial={{
            opacity: 0,
            y: 45,
            scale: 0.97,
          }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
          }}
          transition={{
            duration: 0.8,
            delay: 0.15,
          }}
          className="relative w-full max-w-[520px] shrink-0 lg:ml-auto"
        >
          {/* glow */}

          <div
            className="
              pointer-events-none
              absolute
              -inset-5
              -z-10
              rounded-[40px]
              bg-gradient-to-br
              from-blue-300/20
              via-white/60
              to-indigo-300/20
              blur-2xl
            "
          />

          <div
            className="
              relative
              overflow-hidden
              rounded-[30px]
              border
              border-white/90
              bg-white/72
              p-7
              shadow-[0_30px_85px_rgba(7,26,74,0.14)]
              backdrop-blur-[28px]
              sm:p-9
            "
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent" />

            {/* Heading */}

            <motion.div
              initial={{
                opacity: 0,
                y: 15,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration: 0.6,
              }}
            >
              <span className="text-[11px] font-black uppercase tracking-[0.22em] text-[#0A5FC0]">
                My Bridge
              </span>

              <h2
                className="mt-2 text-[34px] font-semibold tracking-[-0.03em] text-[#071A4A] sm:text-[38px]"
                style={{
                  fontFamily: '"Playfair Display", Georgia, serif',
                }}
              >
                Welcome back.
              </h2>

              <p className="mt-3 text-[14px] font-medium leading-6 text-slate-500">
                Sign in to access your personalized Bridge experience.
              </p>
            </motion.div>

            <div className="mt-6 rounded-[20px] border border-slate-200 bg-white/70 p-5 shadow-sm">
              <div className="mb-5">
                <h3 className="text-[19px] font-black text-[#071A4A]">
                  {passwordMode === "signin"
                    ? "Sign in with Email & Password"
                    : "Create your BridgeAZ password"}
                </h3>

                <p className="mt-1 text-[12px] font-medium text-slate-500">
                  Access your existing BridgeAZ account securely.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  if (passwordMode === "signup" && passwordSetupVerified) {
                    handleSaveNewPassword(e);
                  } else if (passwordMode === "signup") {
                    handlePasswordSetupRequest(e);
                  } else {
                    handlePasswordLogin(e);
                  }
                }}
                className="space-y-4"
              >
                {/* EMAIL */}
                <div>
                  <label
                    htmlFor="password-login-email"
                    className="mb-2 block text-[12px] font-bold text-slate-500"
                  >
                    Email address
                  </label>

                  <input
                    id="password-login-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={
                      passwordMode === "signup" && passwordSetupVerified
                        ? auth.currentUser?.email || ""
                        : email
                    }
                    onChange={(e) => setEmail(e.target.value)}
                    readOnly={
                      passwordMode === "signup" && passwordSetupVerified
                    }
                    className="w-full rounded-[14px] border border-slate-200 bg-white px-4 py-3.5 text-[14px] font-semibold text-[#071A4A] outline-none transition focus:border-[#0A4BA8] focus:ring-4 focus:ring-blue-100"
                  />
                  {passwordMode === "signup" && passwordSetupVerified && (
                    <p className="mt-2 flex items-center gap-2 text-[12px] font-bold text-green-600">
                      ✓ Email verified. You can now save your password.
                    </p>
                  )}
                </div>

                {/* PASSWORD */}
                <div>
                  <label
                    htmlFor="password-login-password"
                    className="mb-2 block text-[12px] font-bold text-slate-500"
                  >
                    Password
                  </label>

                  <div className="relative">
                    <input
                      id="password-login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-[14px] border border-slate-200 bg-white px-4 py-3.5 pr-20 text-[14px] font-semibold text-[#071A4A] outline-none transition focus:border-[#0A4BA8] focus:ring-4 focus:ring-blue-100"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[12px] font-bold text-[#0A4BA8]"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                {/* FORGOT PASSWORD — SIGN IN MODE ONLY */}
                {passwordMode === "signin" && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={loading !== ""}
                      className="text-[12px] font-bold text-[#0A4BA8] transition hover:underline disabled:opacity-50"
                    >
                      {loading === "forgot-password"
                        ? "Sending reset link..."
                        : "Forgot Password?"}
                    </button>
                  </div>
                )}

                {/* CONFIRM PASSWORD — CREATE PASSWORD ONLY */}
                {passwordMode === "signup" && (
                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="mb-2 block text-[12px] font-bold text-slate-500"
                    >
                      Confirm Password
                    </label>

                    <input
                      id="confirm-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder="Confirm your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-[14px] border border-slate-200 bg-white px-4 py-3.5 text-[14px] font-semibold text-[#071A4A] outline-none transition focus:border-[#0A4BA8] focus:ring-4 focus:ring-blue-100"
                    />
                  </div>
                )}

                {/* PASSWORD SETUP EMAIL SENT */}
                {passwordMode === "signup" &&
                  passwordSetupSent &&
                  !passwordSetupVerified && (
                    <div className="rounded-[14px] border border-blue-200 bg-blue-50 p-4">
                      <p className="text-[13px] font-bold text-[#071A4A]">
                        Check your email!
                      </p>

                      <p className="mt-2 text-[12px] leading-5 text-slate-600">
                        We've sent a secure verification link to your email
                        address. Open the link to verify your email and finish
                        creating your password.
                      </p>
                    </div>
                  )}

                {/* SIGN IN BUTTON */}
                <button
                  type="submit"
                  disabled={loading !== ""}
                  className="flex w-full items-center justify-center gap-2 rounded-[15px] bg-gradient-to-r from-[#071A4A] to-[#0A65CD] px-5 py-4 text-[14px] font-black text-white shadow-lg transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {["password", "password-setup", "save-password"].includes(
                    loading,
                  ) ? (
                    <>
                      <Spinner white />
                      {loading === "password"
                        ? "Signing in..."
                        : loading === "password-setup"
                          ? "Sending verification link..."
                          : "Saving password..."}
                    </>
                  ) : (
                    <>
                      <LockKeyhole size={17} />
                      {passwordMode === "signup"
                        ? passwordSetupVerified
                          ? "Save Password"
                          : "Send Verification Link"
                        : "Sign In"}
                    </>
                  )}
                </button>
              </form>
              <div className="mt-5 text-center">
                <p className="text-[13px] font-medium text-slate-500">
                  {passwordMode === "signin"
                    ? "Don't have a password yet?"
                    : "Already have a password?"}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setPasswordMode(
                      passwordMode === "signin" ? "signup" : "signin",
                    );
                    setPassword("");
                    setConfirmPassword("");
                  }}
                  className="mt-2 text-[13px] font-black text-[#0A4BA8] hover:underline"
                >
                  {passwordMode === "signin"
                    ? "Create Password"
                    : "Back to Sign In"}
                </button>
              </div>
            </div>

            {/* =====================================================
                GOOGLE
            ===================================================== */}

            <div className="mt-8">
              <motion.button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading !== ""}
                whileHover={
                  loading !== ""
                    ? {}
                    : {
                        y: -2,
                      }
                }
                whileTap={
                  loading !== ""
                    ? {}
                    : {
                        scale: 0.99,
                      }
                }
                className="
                  flex
                  w-full
                  cursor-pointer
                  items-center
                  justify-center
                  gap-3
                  rounded-[15px]
                  border
                  border-slate-200
                  bg-white/80
                  px-5
                  py-4
                  text-[15px]
                  font-black
                  text-[#071A4A]
                  shadow-sm
                  transition
                  hover:border-blue-200
                  hover:bg-white
                  hover:shadow-lg
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              >
                {loading === "google" ? <Spinner /> : <GoogleIcon />}

                {loading === "google"
                  ? "Signing in..."
                  : "Continue with Google"}
              </motion.button>
            </div>

            {/* =====================================================
    EMAIL + PASSWORD LOGIN
===================================================== */}

            {/* =====================================================
                DIVIDER
            ===================================================== */}

            <div className="my-7 flex items-center gap-4">
              <div className="h-px flex-1 bg-slate-200" />

              <span className="whitespace-nowrap text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                or continue with email
              </span>

              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {/* =====================================================
                EMAIL MAGIC LINK
            ===================================================== */}

            <AnimatePresence mode="wait">
              {!emailSent ? (
                <motion.form
                  key="email-form"
                  onSubmit={handleEmailLogin}
                  initial={{
                    opacity: 0,
                  }}
                  animate={{
                    opacity: 1,
                  }}
                  exit={{
                    opacity: 0,
                  }}
                >
                  <label
                    htmlFor="bridge-email"
                    className="mb-2 block text-[12px] font-bold text-slate-500"
                  >
                    Email address
                  </label>

                  <div className="relative">
                    <EmailIcon />

                    <input
                      id="bridge-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="
                        w-full
                        rounded-[14px]
                        border
                        border-slate-200
                        bg-white/65
                        py-4
                        pl-12
                        pr-4
                        text-[15px]
                        font-semibold
                        text-[#071A4A]
                        outline-none
                        transition
                        placeholder:font-normal
                        placeholder:text-slate-300
                        hover:border-blue-200
                        focus:border-[#0A4BA8]/50
                        focus:bg-white
                        focus:ring-4
                        focus:ring-blue-100/60
                      "
                    />
                  </div>

                  {/* CTA */}

                  <motion.button
                    whileHover={
                      loading !== ""
                        ? {}
                        : {
                            y: -2,
                          }
                    }
                    whileTap={
                      loading !== ""
                        ? {}
                        : {
                            scale: 0.985,
                          }
                    }
                    type="submit"
                    disabled={loading !== ""}
                    className="
                      group
                      relative
                      mt-4
                      flex
                      w-full
                      cursor-pointer
                      items-center
                      justify-between
                      overflow-hidden
                      rounded-[18px]
                      bg-gradient-to-r
                      from-[#071A4A]
                      via-[#073A91]
                      to-[#0A65CD]
                      py-2
                      pl-6
                      pr-2
                      text-[15px]
                      font-black
                      text-white
                      shadow-[0_14px_38px_rgba(10,75,168,0.25)]
                      transition
                      disabled:cursor-not-allowed
                      disabled:opacity-60
                    "
                  >
                    {!loading && (
                      <motion.span
                        animate={{
                          x: ["-180%", "340%"],
                        }}
                        transition={{
                          duration: 2.6,
                          repeat: Infinity,
                          repeatDelay: 4,
                        }}
                        className="pointer-events-none absolute inset-y-0 w-24 rotate-12 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                      />
                    )}

                    <span className="relative z-10">
                      {loading === "email" ? (
                        <span className="flex items-center gap-2.5">
                          <Spinner white />
                          Sending sign-in link...
                        </span>
                      ) : (
                        "Send me a sign-in link"
                      )}
                    </span>

                    <span
                      className="
                        relative
                        z-10
                        flex
                        h-11
                        w-11
                        items-center
                        justify-center
                        rounded-[13px]
                        bg-white
                        text-[#0A4BA8]
                        shadow-md
                        transition-transform
                        duration-300
                        group-hover:rotate-45
                      "
                    >
                      <ArrowUpRight size={20} strokeWidth={2.5} />
                    </span>
                  </motion.button>

                  <p className="mt-4 text-center text-[11px] font-semibold leading-5 text-slate-400">
                    No password needed. We&apos;ll email you a secure link to
                    sign in.
                  </p>
                </motion.form>
              ) : (
                /* =================================================
                   EMAIL SENT
                ================================================= */

                <motion.div
                  key="email-sent"
                  initial={{
                    opacity: 0,
                    scale: 0.97,
                    y: 8,
                  }}
                  animate={{
                    opacity: 1,
                    scale: 1,
                    y: 0,
                  }}
                  exit={{
                    opacity: 0,
                  }}
                  className="
                    rounded-[22px]
                    border
                    border-blue-100
                    bg-gradient-to-br
                    from-blue-50/80
                    to-white/80
                    p-6
                    text-center
                    shadow-sm
                  "
                >
                  <div
                    className="
                      mx-auto
                      flex
                      h-14
                      w-14
                      items-center
                      justify-center
                      rounded-full
                      bg-gradient-to-br
                      from-[#071A4A]
                      to-[#0A5FC0]
                      text-2xl
                      font-black
                      text-white
                      shadow-lg
                    "
                  >
                    ✓
                  </div>

                  <h3
                    className="mt-4 text-[24px] font-semibold text-[#071A4A]"
                    style={{
                      fontFamily: '"Playfair Display", Georgia, serif',
                    }}
                  >
                    Check your inbox
                  </h3>

                  <p className="mt-2 text-sm font-medium leading-6 text-slate-500">
                    We sent your secure Bridge sign-in link to
                  </p>

                  <p className="mt-1 break-all text-sm font-black text-[#0A5FC0]">
                    {email}
                  </p>

                  <button
                    type="button"
                    onClick={() => setEmailSent(false)}
                    className="mt-5 cursor-pointer text-sm font-black text-[#071A4A] underline decoration-slate-300 underline-offset-4 transition hover:text-[#0A5FC0]"
                  >
                    Use a different email
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* =====================================================
                SECURITY TEXT
            ===================================================== */}

            <div className="mt-7 border-t border-slate-200/70 pt-5">
              <p className="flex items-center justify-center gap-2 text-center text-[11px] font-semibold leading-5 text-slate-400">
                <LockKeyhole size={12} className="shrink-0" />
                Secure sign-in to your Bridge member experience
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </main>
  );
}

/* =====================================================
   SPINNER
===================================================== */

function Spinner({ white = false }) {
  return (
    <span
      className={`h-5 w-5 animate-spin rounded-full border-2 ${
        white
          ? "border-white/35 border-t-white"
          : "border-slate-300 border-t-[#071A4A]"
      }`}
    />
  );
}

/* =====================================================
   GOOGLE ICON
===================================================== */

function GoogleIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"
      />

      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.63-2.41l-3.24-2.51c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.59A10 10 0 0 0 12 22Z"
      />

      <path
        fill="#FBBC05"
        d="M6.39 13.91A6.02 6.02 0 0 1 6.08 12c0-.66.11-1.3.31-1.91V7.5H3.04A10 10 0 0 0 2 12c0 1.61.38 3.14 1.04 4.5l3.35-2.59Z"
      />

      <path
        fill="#EA4335"
        d="M12 5.96c1.47 0 2.8.51 3.84 1.5l2.88-2.88A9.67 9.67 0 0 0 12 2a10 10 0 0 0-8.96 5.5l3.35 2.59C7.18 7.72 9.39 5.96 12 5.96Z"
      />
    </svg>
  );
}

/* =====================================================
   EMAIL ICON
===================================================== */

function EmailIcon() {
  return (
    <svg
      className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6.5h16v11H4v-11Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      <path
        d="m4.5 7 7.5 6 7.5-6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
