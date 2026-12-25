import type { Locale } from "../i18n/types";

export type PrivacySection = { title: string; body?: string; items?: string[] };
export type PrivacyText = { title: string; updated: string; summary: string; contactLabel: string; sections: PrivacySection[] };

/**
 * What the app really does with personal data, in both languages. `{email}` is
 * replaced by the contact address. Change it when the data changes: a new table with
 * a user id, a new supplier, another retention period.
 */
export const PRIVACY: Record<Locale, PrivacyText> = {
  ro: {
    title: "Politica de confidențialitate",
    updated: "Actualizată la 25 decembrie 2026",
    summary: "Păstrăm doar datele de care are nevoie contul tău, nu le vindem și le ștergem dacă ne ceri.",
    contactLabel: "Scrie-ne la {email}",
    sections: [
      { title: "Cine răspunde de date", body: "Administratorul aplicației Footy Predictor. Pentru orice întrebare sau cerere despre datele tale, scrie la {email}." },
      {
        title: "Ce date păstrăm",
        items: [
          "Contul: adresa de email și parola, criptată de serviciul de autentificare. Noi nu o putem vedea.",
          "Profilul: planul, ligile favorite, meciurile urmărite, alertele alese și numele afișat, dacă îl completezi.",
          "Folosirea aplicației: meciurile pentru care ai cerut predicții, biletele salvate, câte predicții ai folosit pe zi, când ai fost activ ultima dată și ce ecrane deschizi.",
          "Mesajele pe care ni le trimiți din aplicație.",
          "Dacă activezi notificările push: adresa tehnică a dispozitivului tău.",
          "Dacă inviți prieteni sau vii printr-o invitație: legătura dintre conturi și o amprentă a adresei IP, folosită doar împotriva abuzurilor.",
          "Dacă ai plătit un abonament prin Stripe: identificatorul de client. Datele cardului rămân la Stripe, nu ajung la noi."
        ]
      },
      { title: "Dacă nu ai cont", body: "Numărăm vizitele și paginile deschise cu un cod aleatoriu, fără nume și fără să păstrăm adresa IP în aceste statistici. Ținem minte în browserul tău limba, tema și alte preferințe." },
      {
        title: "De ce le folosim",
        items: [
          "Ca să îți funcționeze contul și predicțiile, adică serviciul pe care l-ai cerut.",
          "Ca să oprim abuzurile și să înțelegem ce merge și ce nu în aplicație, adică interesul nostru legitim.",
          "Ca să îți trimitem alerte pe email sau push, doar cu acordul tău. Îl poți retrage oricând din Notificări."
        ]
      },
      { title: "Cine le mai vede", body: "Doar serviciile cu care rulează aplicația: Supabase (baza de date și autentificarea), Vercel (găzduirea), Resend (emailurile), Stripe (plățile) și serviciul de notificări al browserului tău. Unele pot prelucra date în afara Uniunii Europene. Nu vindem datele și nu le dăm în scop publicitar." },
      { title: "Cât timp le păstrăm", body: "Datele contului, cât timp ai cont. Statisticile de vizite și de ecrane deschise, cel mult 90 de zile. Dacă ne ceri ștergerea contului, ștergem și datele legate de el, în afara celor pe care legea ne obligă să le păstrăm, cum ar fi cele despre plăți." },
      { title: "Drepturile tale", body: "Poți cere o copie a datelor, corectarea, ștergerea sau limitarea folosirii lor și te poți opune prelucrării. Din Setări descarci singur datele contului, ale profilului și alertele trimise; pentru restul scrie la {email}. Răspundem în cel mult o lună. Te poți adresa și Autorității Naționale de Supraveghere a Prelucrării Datelor cu Caracter Personal (dataprotection.ro)." },
      { title: "Vârsta", body: "Aplicația este pentru persoane de cel puțin 18 ani." }
    ]
  },
  en: {
    title: "Privacy policy",
    updated: "Updated on 25 December 2026",
    summary: "We keep only the data your account needs, we do not sell it, and we delete it if you ask.",
    contactLabel: "Write to us at {email}",
    sections: [
      { title: "Who is responsible for the data", body: "The administrator of the Footy Predictor app. For any question or request about your data, write to {email}." },
      {
        title: "What we keep",
        items: [
          "The account: your email address and password, encrypted by the sign-in service. We cannot see it.",
          "The profile: your plan, favourite leagues, followed matches, chosen alerts and the display name, if you set one.",
          "How you use the app: the matches you asked predictions for, saved tickets, how many predictions you used per day, when you were last active and which screens you open.",
          "The messages you send us from the app.",
          "If you turn on push notifications: the technical address of your device.",
          "If you invite friends or join through an invitation: the link between the accounts and a fingerprint of the IP address, used only against abuse.",
          "If you paid for a subscription through Stripe: the customer identifier. Card details stay with Stripe and never reach us."
        ]
      },
      { title: "If you have no account", body: "We count visits and opened pages with a random code, without a name and without keeping the IP address in these statistics. Your browser remembers the language, theme and other preferences." },
      {
        title: "Why we use it",
        items: [
          "To run your account and predictions, the service you asked for.",
          "To stop abuse and understand what works in the app, our legitimate interest.",
          "To send you alerts by email or push, only with your consent. You can withdraw it any time in Notifications."
        ]
      },
      { title: "Who else sees it", body: "Only the services the app runs on: Supabase (database and sign-in), Vercel (hosting), Resend (emails), Stripe (payments) and your browser's notification service. Some may process data outside the European Union. We do not sell the data or share it for advertising." },
      { title: "How long we keep it", body: "Account data, for as long as you have an account. Statistics of visits and opened screens, at most 90 days. If you ask us to delete the account, we also delete the data linked to it, except what the law requires us to keep, such as payment records." },
      { title: "Your rights", body: "You can ask for a copy of your data, its correction, deletion or restriction, and you can object to its use. In Settings you can download the account, profile and sent alerts yourself; for the rest write to {email}. We answer within one month. You can also contact the Romanian data protection authority (dataprotection.ro)." },
      { title: "Age", body: "The app is for people aged 18 or over." }
    ]
  }
};
