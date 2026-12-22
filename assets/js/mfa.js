(async () => {
    if (!window.db) return;
    const $ = (id) => document.getElementById(id);
    const fail = (error) => ($("message").textContent = error.message);
    $("signout").onclick = async () => {
      await db.auth.signOut();
      location.replace("/login.html");
    };
  
    const { data: { user } } = await db.auth.getUser();
    if (!user) return location.replace("/login.html");
    const { data: me } = await db.from("profiles").select("role").eq("id", user.id).single();
    const { data: level } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (me?.role !== "admin" || level?.currentLevel === "aal2") return location.replace("/");
  
    const { data: factors, error } = await db.auth.mfa.listFactors();
    if (error) return fail(error);
    let factorId = factors.totp[0]?.id;
  
    if (!factorId) {
      // Clear any half-finished setup before starting a new one.
      for (const f of factors.all) await db.auth.mfa.unenroll({ factorId: f.id });
      const { data, error: enrollError } = await db.auth.mfa.enroll({ factorType: "totp" });
      if (enrollError) return fail(enrollError);
      factorId = data.id;
      $("qr").src = data.totp.qr_code;
      $("secret").textContent = data.totp.secret;
      $("setup").hidden = false;
    }
  
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      const { error: codeError } = await db.auth.mfa.challengeAndVerify(
        { factorId, code: $("code").value });
      if (codeError) return fail(codeError);
      location.replace("/");
    };
  })();