import "./globals.css";
export const metadata = {
  title: "Folio · Workspace",
  description: "Organize work on Kanban boards.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
