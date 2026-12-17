export type User = {
  id: string;
  email: string;
  name: string;
  role: "super_admin" | "sales" | "marketing";
  active: boolean;
};
