export interface PublicContactInformation {
  address?: string;
  phone?: string;
  email?: string;
  mapUrl?: string;
}

export interface PublicSiteConfiguration {
  businessName: string;
  slogan: string;
  contact: PublicContactInformation;
}

export const publicSiteConfig: PublicSiteConfiguration = {
  businessName: "La Rosinelda",
  slogan: "El placer de saborear",
  contact: {},
};
