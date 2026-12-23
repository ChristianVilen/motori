import { createFileRoute } from "@tanstack/react-router";
import { SITE_NAME } from "~/lib/constants";

export const Route = createFileRoute("/tietosuoja")({
	head: () => ({
		meta: [{ title: `Tietosuoja — ${SITE_NAME}` }],
	}),
	component: Tietosuoja,
});

function Tietosuoja() {
	return (
		<article className="mx-auto max-w-3xl px-4 py-10">
			<h1 className="font-heading text-3xl font-bold text-foreground">Tietosuojaseloste</h1>
			<p className="mt-2 text-sm text-muted">Päivitetty viimeksi: 23.12.2026</p>

			<p className="mt-6 text-sm text-foreground">
				Tämä tietosuojaseloste kuvaa, miten Motori kerää ja käsittelee henkilötietojasi EU:n yleisen
				tietosuoja-asetuksen (GDPR, 2016/679) mukaisesti.
			</p>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">1. Rekisterinpitäjä</h2>
				<p className="mt-3 text-sm text-foreground">
					Christian Vilen
					<br />
					Sähköposti: support@motori.fi
				</p>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					2. Kerättävät henkilötiedot
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>Keräämme seuraavia henkilötietoja:</p>
					<ul className="ml-4 list-disc space-y-2">
						<li>
							<strong>Tilitiedot:</strong> nimi ja sähköpostiosoite sekä salasana (salattu),
							puhelinnumero ja kaupunki, jos annat ne
						</li>
						<li>
							<strong>Yritystilin tiedot:</strong> yrityksen nimi, Y-tunnus, kaupunki ja verkkosivu,
							jotka näkyvät muille käyttäjille. Jos ylläpito lisää ilmoituksen yrityksen puolesta,
							tallennamme tiedon siitä, kuka ylläpitäjä sen lisäsi.
						</li>
						<li>
							<strong>Ilmoitustiedot:</strong> julkaisemasi ilmoituksen tiedot, kuvaukset ja kuvat,
							jotka näkyvät muille käyttäjille
						</li>
						<li>
							<strong>Tallennetut haut:</strong> hakuehdot, tieto siitä, haluatko uudet ilmoitukset
							sähköpostiin, ja viimeisimmän lähetyksen ajankohta
						</li>
						<li>
							<strong>Lokitiedot:</strong> IP-osoite ja palvelimen lokitiedot palvelun teknistä
							ylläpitoa ja turvallisuutta varten
						</li>
					</ul>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					3. Käyttötarkoitukset ja oikeusperusta
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>Käsittelemme henkilötietojasi seuraaviin tarkoituksiin:</p>
					<ul className="ml-4 list-disc space-y-2">
						<li>
							<strong>Palvelun tarjoaminen</strong> – tilin hallinta ja ilmoitusten julkaisu
							(oikeusperusta: sopimuksen täytäntöönpano)
						</li>
						<li>
							<strong>Tallennettujen hakujen sähköpostit</strong> – lähetämme hakuihisi sopivat
							uudet ilmoitukset enintään kerran päivässä. Voit lopettaa ne viestin linkistä tai
							tallennetuista hauistasi. (oikeusperusta: sopimuksen täytäntöönpano)
						</li>
						<li>
							<strong>Käyttäjätunnistus</strong> – kirjautumisen varmentaminen (oikeusperusta:
							sopimuksen täytäntöönpano)
						</li>
						<li>
							<strong>Turvallisuus ja väärinkäytösten esto</strong> – lokitiedot (oikeusperusta:
							oikeutettu etu)
						</li>
						<li>
							<strong>Palvelun kehittäminen</strong> – käyttötilastot, jotka kuvataan kohdassa 9
							(oikeusperusta: oikeutettu etu)
						</li>
					</ul>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					4. Tietojen luovuttaminen
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>
						Emme myy tai luovuta henkilötietojasi kolmansille osapuolille markkinointitarkoituksiin.
					</p>
					<p>
						Ilmoituksessasi julkaisemasi tiedot (moottoripyörän tiedot, kuvat) ovat näkyvissä
						kaikille palvelun käyttäjille.
					</p>
					<p>Voimme luovuttaa tietoja viranomaisille, jos laki sitä edellyttää.</p>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					5. Alihankkijat ja tietojen siirrot
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>Käytämme seuraavia alihankkijoita henkilötietojen käsittelyssä:</p>
					<ul className="ml-4 list-disc space-y-2">
						<li>
							<strong>Hetzner Online GmbH</strong> (palvelinhostaus, Saksa) — palvelimet, joilla
							palvelu toimii
						</li>
						<li>
							<strong>Resend Inc.</strong> (sähköpostipalvelu, USA) — palvelun sähköpostit, kuten
							kirjautumiskoodit, rekisteröintivahvistukset ja tallennettujen hakujen uudet
							ilmoitukset
						</li>
						<li>
							<strong>Cloudflare Inc.</strong> (tietoliikenne, tietoturva ja tiedostojen tallennus,
							USA) — liikenne kulkee Cloudflaren verkon kautta, ja palveluun ladatut kuvat
							säilytetään Cloudflaren R2-tallennuspalvelussa EU:n alueella
						</li>
					</ul>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">6. Säilytysaika</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>
						Säilytämme henkilötietojasi niin kauan kuin tilisi on aktiivinen. Kun poistat tilisi,
						kaikki henkilötietosi (mukaan lukien ilmoitukset, kuvat ja profiilitiedot) poistetaan
						välittömästi ja pysyvästi.
					</p>
					<p>
						Palvelimen lokitiedot (IP-osoitteet) säilytetään enintään 90 päivää turvallisuus- ja
						väärinkäytösten estotarkoituksiin.
					</p>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					7. Rekisteröidyn oikeudet
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>Sinulla on oikeus:</p>
					<ul className="ml-4 list-disc space-y-2">
						<li>tarkastaa, mitä tietoja sinusta on tallennettu</li>
						<li>vaatia virheellisten tietojen oikaisua</li>
						<li>vaatia tietojesi poistamista</li>
						<li>siirtää tietosi toiselle rekisterinpitäjälle (tietojen siirrettävyys)</li>
						<li>vastustaa tietojesi käsittelyä oikeutettuun etuun perustuvissa tilanteissa</li>
					</ul>
					<p>Oikeuksien käyttämiseksi ota yhteyttä: support@motori.fi</p>
					<p>
						Jos koet, että henkilötietojesi käsittely on lainvastaista, voit tehdä valituksen
						tietosuojavaltuutetun toimistoon:{" "}
						<a
							href="https://tietosuoja.fi"
							className="text-foreground underline underline-offset-2 hover:text-foreground"
							target="_blank"
							rel="noreferrer"
						>
							tietosuoja.fi
						</a>
					</p>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					8. Evästeet ja selaimen tallennustila
				</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>
						Käytämme ainoastaan teknisesti välttämättömiä evästeitä kirjautumisen ylläpitoon. Emme
						käytä mainos- tai seurantaevästeitä.
					</p>
					<p>
						Keskeneräinen ilmoitus kuvineen tallentuu omaan selaimeesi. Luonnosta voi käyttää 14
						päivää viimeisestä muutoksesta. Se poistuu, kun julkaiset ilmoituksen tai tyhjennät
						lomakkeen. Emme saa luonnoksen tietoja ennen kuin julkaiset ilmoituksen.
					</p>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">9. Käyttötilastot</h2>
				<div className="mt-3 space-y-3 text-sm text-foreground">
					<p>
						Laskemme palvelimella, kuinka monta käyntiä sivustolla on päivässä, miltä sivustolta tai
						mistä kampanjasta kävijät tulevat ja minkä sivun he avaavat ensin. Laskemme myös, kuinka
						monta kertaa ilmoitusta ja sen puhelinnumeroa on katsottu ja kuinka monta keskustelua
						siitä on aloitettu. Ilmoittaja näkee oman ilmoituksensa luvut, mutta ei sitä, kuka
						ilmoitusta on katsonut.
					</p>
					<p>
						Tallennamme vain päivittäiset yhteismäärät, enintään kahden vuoden ajan. Ilmoituksen
						kokonaismäärät säilyvät niin kauan kuin ilmoitus. Emme käytä tilastointiin evästeitä
						emmekä selaimessa toimivaa seurantaohjelmaa.
					</p>
					<p>
						Jotta sama kävijä ei tule lasketuksi monta kertaa, palvelin muodostaa IP-osoitteesta ja
						selaimen tiedoista tunnisteen. Se on vain palvelimen muistissa ja vaihtuu päivittäin.
						Ilmoituksen katseluissa palvelin muistaa IP-osoitteen tai käyttäjätunnuksen minuutin
						ajan. Näitä tietoja ei tallenneta tilastoihin.
					</p>
				</div>
			</section>

			<section className="mt-8 border-t border-border pt-5">
				<h2 className="font-heading text-xl font-semibold text-foreground">
					10. Muutokset tietosuojaselosteeseen
				</h2>
				<p className="mt-3 text-sm text-foreground">
					Voimme päivittää tätä tietosuojaselostetta. Merkittävistä muutoksista ilmoitetaan
					sähköpostitse rekisteröityneille käyttäjille.
				</p>
			</section>
		</article>
	);
}
