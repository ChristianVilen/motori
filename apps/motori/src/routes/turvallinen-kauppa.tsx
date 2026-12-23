import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { SITE_NAME, SITE_URL } from "~/lib/constants";

const TITLE = `Turvallinen kauppa — ${SITE_NAME}`;
const DESCRIPTION =
	"Ohjeet käytetyn moottoripyörän, varusteiden ja varaosien turvalliseen ostamiseen ja myymiseen.";
const TRAFICOM = "https://www.traficom.fi/fi/autoilijat/ajoneuvon-osto-ja-myynti";

export const Route = createFileRoute("/turvallinen-kauppa")({
	head: () => ({
		meta: [
			{ title: TITLE },
			{ name: "description", content: DESCRIPTION },
			{ property: "og:title", content: TITLE },
			{ property: "og:description", content: DESCRIPTION },
			{ property: "og:type", content: "website" },
			{ property: "og:url", content: `${SITE_URL}/turvallinen-kauppa` },
		],
		links: [{ rel: "canonical", href: `${SITE_URL}/turvallinen-kauppa` }],
	}),
	component: TurvallinenKauppa,
});

function OutsideLink({ href, children }: { href: string; children: ReactNode }) {
	return (
		<a href={href} className="underline underline-offset-2" target="_blank" rel="noreferrer">
			{children}
		</a>
	);
}

function TurvallinenKauppa() {
	return (
		<article className="mx-auto max-w-3xl px-4 py-10">
			<h1 className="font-heading text-3xl font-bold text-foreground">Turvallinen kauppa</h1>
			<p className="mt-6 text-foreground">
				Älä maksa ennakkoon äläkä jaa koodeja tai pankkitunnuksia. Motori ei koskaan pyydä niitä
				viestillä, eikä Motorilla ole omaa maksu- tai toimituspalvelua.
			</p>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">Kun ostat</h2>
				<ul className="mt-3 ml-4 list-disc space-y-2 text-foreground">
					<li>Katso pyörä paikan päällä ennen kuin maksat mitään, myös varausmaksua.</li>
					<li>Vertaa rungon valmistenumeroa rekisteröintitodistukseen.</li>
					<li>
						Osta vain rekisteriin merkityltä omistajalta. Omistajan nimen voi tarkistaa
						maksullisella haulla{" "}
						<OutsideLink href={`${TRAFICOM}/tarkista-ajoneuvon-tiedot`}>
							Traficomin palvelussa
						</OutsideLink>
						.
					</li>
					<li>
						Jos omistajaksi on merkitty rahoitusyhtiö, pyörässä on rahoitusta maksamatta. Sovi
						kaupasta myös rahoitusyhtiön kanssa ennen kuin maksat.
					</li>
					<li>Epäile hintaa, joka on selvästi muita halvempi, ja myyjää, joka kiirehtii.</li>
					<li>
						Hanki liikennevakuutus ennen kuin ajat, ja ilmoita omistajanvaihdos Traficomille 7
						päivän kuluessa.
					</li>
					<li>
						Nouda varusteet ja varaosat itse, jos voit. Jos myyjä lähettää tuotteen, pyydä siitä
						ensin uusia kuvia.
					</li>
				</ul>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">Kun myyt</h2>
				<ul className="mt-3 ml-4 list-disc space-y-2 text-foreground">
					<li>
						Luovuta pyörä, avaimet ja paperit vasta, kun raha näkyy omalla tililläsi. Kuvakaappaus
						maksusta ei riitä.
					</li>
					<li>
						Älä avaa ostajan lähettämää maksu- tai toimituslinkkiä. Et tarvitse kortin numeroa tai
						pankkitunnuksia rahan vastaanottamiseen.
					</li>
					<li>Tarkista ajokortti ennen koeajoa ja pyydä koeajon ajaksi vakuus.</li>
					<li>
						Tee{" "}
						<OutsideLink href={`${TRAFICOM}/myyja-tee-ajoneuvolle-luovutusilmoitus`}>
							luovutusilmoitus Traficomille
						</OutsideLink>{" "}
						heti, kun kauppa on tehty. Vastuusi pyörästä päättyy luovutuspäivään. Tarvitset ostajan
						henkilötunnuksen tai Y-tunnuksen.
					</li>
				</ul>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">Tehkää kauppakirja</h2>
				<p className="mt-3 text-foreground">
					Kirjallinen sopimus auttaa, jos kaupasta tulee erimielisyyttä. Voitte täyttää ja tulostaa{" "}
					<Link to="/kauppakirja" className="underline underline-offset-2">
						moottoripyörän kauppakirjan
					</Link>{" "}
					Motorissa maksutta.
				</p>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					Jos epäilet huijausta
				</h2>
				<ul className="mt-3 ml-4 list-disc space-y-2 text-foreground">
					<li>
						Jos maksoit tai annoit korttisi tai pankkisi tietoja, ota heti yhteys pankkiisi. Tee sen
						jälkeen{" "}
						<OutsideLink href="https://poliisi.fi/tee-rikosilmoitus">
							rikosilmoitus poliisille
						</OutsideLink>
						.
					</li>
					<li>
						Kerro epäilyttävästä ilmoituksesta meille. Kirjaudu sisään, avaa ilmoitus ja valitse
						sivun lopusta Ilmoita. Voit myös kirjoittaa osoitteeseen{" "}
						<a href="mailto:support@motori.fi" className="underline underline-offset-2">
							support@motori.fi
						</a>
						.
					</li>
				</ul>
			</section>
		</article>
	);
}
