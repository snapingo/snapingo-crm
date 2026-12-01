import CustomPackagesListPage, {
  type CustomPackagesSearchParams,
} from "@/components/admin/customPackages/CustomPackagesListPage";

export default function SuperAdminCustomPackagesPage({ searchParams }: { searchParams: Promise<CustomPackagesSearchParams> }) {
  return <CustomPackagesListPage basePath="/super-admin" searchParams={searchParams} />;
}
