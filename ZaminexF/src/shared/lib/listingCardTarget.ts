type ListingCard = {
  id: string | number;
  isMine: boolean;
};

type ListingCardTarget = {
  kind: "listing-detail" | "modal";
  id: string | number;
};

export function listingCardTarget({ id, isMine }: ListingCard): ListingCardTarget {
  return { kind: isMine === true ? "listing-detail" : "modal", id };
}
