export function giftSample(category: string, productId?:string) {
  if(productId && ["frames","canvas","wooden","prints"].includes(category)){const samples=["family","wedding","baby","engagement","anniversary"];return "/products/frame-sample-"+samples[Number(productId.match(/\d+$/)?.[0]||0)%samples.length]+".jpg";}
  return category === "drinkware" ? "/products/mug-sample-couple.jpg" : category === "led" ? "/products/translight-sample.jpg" : category === "gods-collection" ? "/deities/shrinathji.jpg" : category === "albums" || category === "magazines" ? "/products/magazine-cover.jpg" : category === "acrylic" ? "/products/frame-sample-anniversary.jpg" : category === "prints" ? "/products/frame-sample-baby.jpg" : "/products/frame-sample-family.jpg";
}
