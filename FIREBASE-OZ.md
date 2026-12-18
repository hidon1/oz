# חיבור עוז ל־Firebase 1234

פרויקט `project-124056294089354005`, אתר `https://hidon1.github.io/oz/`. אפליקציית Android טוענת את האתר, ולכן שינויי הממשק והעיבוד מתעדכנים מאותו מקום. להפעלת חשבון באפליקציה: Authentication → Sign-in method → Email/Password; גישה לענן דורשת דוא״ל מאומת. בדפדפן ניתן גם Google אם הספק מופעל והדומיין `hidon1.github.io` מורשה. App Check משתמש במפתח reCAPTCHA Enterprise ציבורי בלבד.

## Firestore: רשימת קבצים פרטית
בתוך `match /databases/{database}/documents` הוסף את הבלוק הבא ליד הכללים הקיימים. **אין להחליף את כל הכללים של הפרויקט.** ודא שאין כלל רחב יותר שמתיר גישה לנתיב; כללי Firebase חופפים מתירים גישה אם אחד מהם מתיר.

```
match /ozUsers/{uid}/files/{fileId} {
  allow get, list: if request.auth != null && request.auth.uid == uid && request.auth.token.email_verified == true;
  allow create: if request.auth != null && request.auth.uid == uid && request.auth.token.email_verified == true
    && request.resource.data.keys().hasAll(['name', 'size', 'contentType', 'createdAt'])
    && request.resource.data.keys().hasOnly(['name', 'size', 'contentType', 'createdAt'])
    && request.resource.data.name is string
    && request.resource.data.name.size() > 0
    && request.resource.data.name.size() <= 255
    && request.resource.data.size is int
    && request.resource.data.size > 0
    && request.resource.data.size <= 20 * 1024 * 1024
    && request.resource.data.contentType is string
    && request.resource.data.contentType.size() <= 100
    && request.resource.data.createdAt == request.time;
}
```

## Storage: הקבצים עצמם
בתוך `match /b/{bucket}/o` הוסף את הבלוק הבא. שים לב שהקמת דלי Firebase Storage חדש דורשת תוכנית Blaze; אל תפעיל חיוב רק לצורך עיבוד קובץ. הקובץ נשלח ישירות לעיבוד כשבוחרים עיבוד, ואפשר לשמור עותק מקומי גם בלי Storage.

```
match /ozUsers/{uid}/files/{fileId} {
  allow get, delete: if request.auth != null && request.auth.uid == uid && request.auth.token.email_verified == true;
  allow create: if request.auth != null && request.auth.uid == uid && request.auth.token.email_verified == true
    && request.resource.size > 0
    && request.resource.size <= 20 * 1024 * 1024
    && request.resource.contentType != null
    && request.resource.contentType.matches(
      '(application/(pdf|json|vnd[.]openxmlformats-officedocument[.]wordprocessingml[.]document)|text/(plain|markdown|csv)|image/(png|jpeg|webp|gif|heic|heif)|audio/[a-z0-9.+-]+|video/[a-z0-9.+-]+)'
    );
}
```

לפתיחת עותק מהענן דרך SDK בלי קישור הורדה ציבורי, הגדר CORS בדלי עבור המקור המדויק `https://hidon1.github.io` ו־GET בלבד אם נדרש. בדוק כניסה בדפדפן/Android; העלאת קובץ דמה; פתיחה מחדש והפקת טקסט; דחיית קריאה מחשבון אחר ומאורח. אין לשנות אכיפה של שירותים אחרים לצורך הבדיקה. עיבוד ישיר מוגבל ל־14 MiB במצטבר לפני המרת הקבצים, והספרייה בענן מוגבלת ל־20 MiB לכל קובץ. שמירה מקומית, העלאה לענן ועיבוד AI הן פעולות נפרדות.

[דרישות חיוב של Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024) · [הורדת קבצים ב־Web](https://firebase.google.com/docs/storage/web/download-files).
