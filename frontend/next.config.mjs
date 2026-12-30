const backend = process.env.BACKEND_URL || "http://127.0.0.1:3000";
export default {
  devIndicators: false,
  async rewrites() {
    return ["auth", "boards", "rbac"].map((group) => ({
      source: "/api/" + group + "/:path*",
      destination: backend + "/" + group + "/:path*",
    }));
  },
};
