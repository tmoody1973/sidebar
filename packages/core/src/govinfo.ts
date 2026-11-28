// GovInfo bill packages carry a version suffix ("BILLS-119s5358is"); one bill can appear several times.
const PACKAGE = /^BILLS-(\d{2,3})(hconres|sconres|hjres|sjres|hres|sres|hr|s)(\d+)[a-z]+$/;

export function billIdFromGovinfo(packageId: string): string | null {
  const m = PACKAGE.exec(packageId);
  return m ? `us-${m[1]}-${m[2]}-${m[3]}` : null;
}
