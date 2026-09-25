import LoginForm from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ da?: string }>;
}) {
  const { da } = await searchParams;
  return <LoginForm da={da ?? "/"} />;
}
