# MarkPocket

เวอร์ชัน `1.0.0` ใช้หน้าตาเดิมบน `main` ส่วนดีไซน์หน้าภาพรวมใหม่แยกไว้ที่ `theme/overview-studio` ดูรายการปรับปรุงใน [CHANGELOG.md](CHANGELOG.md)

แดชบอร์ดกระแสเงินสดส่วนตัว ใช้ **Next.js 16 App Router + React + TypeScript strict** รองรับ desktop และเว็บบนมือถือ ธีมขาว/ดำ เริ่มด้วยข้อมูลสมมติอย่างชัดเจน

## เริ่มพัฒนา

ต้องมี Node.js 22.14 ขึ้นไป

```sh
npm ci
npm run dev
```

เปิด http://localhost:3000

## ย้ายไปคอมพิวเตอร์เครื่องอื่น

Clone repository นี้ แล้วรัน `npm ci` และ `npm run dev` ตามขั้นตอนด้านบน
Repository เก็บเฉพาะซอร์สโค้ดและข้อมูลตัวอย่าง ไม่รวม statement รหัส PDF หรือข้อมูลการเงินจริง

ข้อมูลปัจจุบันเก็บใน localStorage ของแต่ละเบราว์เซอร์ ยังไม่มีฐานข้อมูล cloud หรือระบบซิงก์ข้ามอุปกรณ์
ก่อนย้ายเครื่อง ให้ส่งออก JSON สำรองล่าสุดจากหน้าตั้งค่า เก็บแยกในพื้นที่ส่วนตัว
จากนั้นกู้คืน JSON ผ่านหน้าตั้งค่าบนเครื่องใหม่ ประวัติแชต Codex และสกิลในเครื่องไม่ได้รวมอยู่ใน Git

งานถัดไปคือเพิ่ม API, authentication และ cloud database โดยคงโมดูลนำเข้า SCB เดิมไว้
ห้าม commit ไฟล์ข้อมูลส่วนตัวหรือ `.env` แม้ repository จะเป็น private

```sh
npm run typecheck
npm run test
npm run format:check
npm run build
```

ใช้ `npm run format` เพื่อจัดรูปแบบโค้ด `npm run build` สร้าง static export ใน `out/` ซึ่งนำไปเสิร์ฟผ่าน static hosting ได้ ไม่ใช้ `next start` สำหรับ static export

## โครงสร้าง

```text
src/
  app/                       # Next.js entry points, metadata, root layout
  components/ui/             # Shared icon vocabulary and accessible dialog
  lib/format.ts              # Shared money/date/progress helpers
  styles/
    tokens.css               # Global colors, theme, typography variables
    fonts.css                # Self-hosted Noto Sans Thai font faces
    globals.css              # Reset, shared controls, forms, accessibility
  features/
    finance/
      types.ts               # Typed domain contracts
      config.ts              # Categories, navigation, limits, shared keys
      data/demo.ts           # Fictional fixtures and empty personal state
      hooks/use-finance.ts   # Hydration and explicit persistence
      services/
        calculations.ts      # Pure finance calculations
        csv.ts               # CSV parser, validation, export
        repository.ts        # Versioned browser storage and backup validation
      __tests__/             # Accounting, import, and data-integrity checks
    dashboard/               # Workspace orchestration, chart components, styles
    transactions/            # List, search, filters, editor, category-rule opt-in
    budget/                  # Salary allocation and validated plan editor
    analytics/               # Expense breakdown and monthly comparisons
    goals/                   # Goal balances, deadlines, monthly contribution math
    investments/             # Currency-aware trade ledger, CSV import, stock notes and manual snapshots
    import/                  # Upload staging, duplicate review, explicit commit
    settings/                # Backup, restore, opening balance, data replacement
```

Reusable content, labels, and limits live in `finance/config.ts`; theme tokens and base UI live in `styles/`. Feature modules depend on the finance contracts and pure services, not on each other's mutable state. Public components, hooks, services, and named handlers have JSDoc. Formatting is standardized with Prettier and versions are resolved in `package-lock.json`.

## สิ่งที่ใช้งานได้

- ภาพรวมเงินเข้า ค่าใช้จ่าย เงินลงทุน และกระแสเงินสดตามช่วงเดือน/ปี/ทั้งหมด
- หน้าบัญชี (`#accounts`) พร้อมบัตร SCB/Dime เลขบัญชีปิดบางส่วน และวันที่ของยอดแต่ละบัญชี
- ยอด SCB อิงยอดปิด statement ล่าสุด ส่วน Dime ใช้มูลค่าที่กรอกเอง แยกเงินสด/สินทรัพย์ได้โดยยอดรวมต้องตรงกัน
- ข้อมูลบัญชีอยู่ใน JSON สำรองเดิมได้ และกู้คืนไฟล์รุ่นเก่าที่ยังไม่มีบัญชีได้โดยไม่สร้างยอดขึ้นเอง
- กราฟยอดเงินสดสะสมพร้อมยกยอดจากช่วงก่อนหน้า
- ค้นหา กรอง เพิ่ม และแก้ไขรายการ หมวด ประเภท และโน้ต
- เก็บต้นฉบับแยกจากค่าที่แก้ไข และจำกฎชื่อรายการสำหรับการนำเข้าครั้งหน้า
- แผนเงินเดือนสุทธิ แก้เปอร์เซ็นต์ได้ โดยต้องรวม 100%
- เป้าหมายออมและพอร์ตลงทุนแบบกรอกมูลค่าเอง
- นำเข้า CSV พร้อม preview แจ้งข้อมูลผิดและรายการอาจซ้ำก่อนยืนยัน
- ส่งออก CSV สำรอง/กู้คืน JSON และเริ่มพื้นที่ข้อมูลจริงแยกจากตัวอย่าง
- บันทึกใน localStorage เฉพาะเบราว์เซอร์นี้ และแจ้งหากการบันทึกล้มเหลว

## มุมมองและหมวด SCB

- ภาพรวมแสดงการ์ด Statement แยกตามไฟล์/เดือนแทนตาราง และไม่มีรายการล่าสุดซ้ำกับหน้ารายการ การ์ดเรียง 6 คอลัมน์เมื่อจอกว้างพอ และลดเหลือ 3/2/1 คอลัมน์ตามพื้นที่
- รายละเอียดและโน้ตขึ้นบรรทัดได้ทั้ง desktop/mobile ตัวอ่าน PDF เก็บข้อความที่ต่อบรรทัดในชื่อและโน้ตสำหรับการนำเข้าใหม่ โดยไม่เดาข้อความที่ไม่มีในต้นฉบับ
- รายการจ่ายบิลเงินออกต่ำกว่า 100 บาทเป็นอาหาร และเกิน 1,000 บาทเป็นของใช้/ช้อปปิ้ง ยอดเท่ากับ 100 และ 1,000 บาทใช้กฎชื่อร้านเดิม เงินเข้าและโอนที่ไม่ใช่จ่ายบิลไม่ใช้กฎยอดเงินนี้
- กฎใหม่ใช้กับ SCB ที่ยังไม่ผ่านการตรวจทาน ทั้งข้อมูลเดิมและการนำเข้าใหม่ โดยรักษารายการที่แก้ด้วยตัวเอง กฎที่ผู้ใช้จำไว้ จำนวนเงิน และหลักฐานจากไฟล์
- เงินออกสีแดง เงินเหลือ/ยอดเงินสดสีเหลืองทอง รองรับธีมขาว/ดำ
- กราฟเงินเข้าออกแสดงมกราคมถึงธันวาคมทีละปี รวมเดือนที่ไม่มีรายการ พร้อม dropdown เลือกปี ลูกศรเลื่อนปี ตารางตัวเลข และการคลิกเดือนที่เชื่อมตัวกรองทั้งหน้า
- เลือกรายเดือนด้วยช่องเดือนและปีแยกกัน รายปีแสดงเฉพาะปี และทั้งหมดซ่อนช่องที่ไม่เกี่ยวข้อง พร้อมสรุปช่วงและจำนวนรายการที่เลือก

## CSV

หัวคอลัมน์บังคับ: `date,description,amount,type`

คอลัมน์เสริม: `category,note`

- `date`: YYYY-MM-DD ค.ศ. เช่น 2026-10-01
- `amount`: จำนวนบาทเป็นบวก ทศนิยมไม่เกินสองตำแหน่ง
- `type`: income, expense, investment, transfer
- `category`: category ID จาก `finance/config.ts`
- รองรับ UTF-8 BOM เครื่องหมายคำพูด comma และบรรทัดใหม่ในข้อความ
- รายการเหมือนกันสองแถวในไฟล์แรกยังคงเป็นสองรายการ
- รายการที่ตรงข้อมูลเดิมถูกแสดงเป็น *อาจซ้ำ* ผู้ใช้เลือกว่าจะรวมได้
- ไฟล์มีข้อผิดพลาดจะยังยืนยันไม่ได้จนแก้ครบ

## Accounting rules

### สมุดลงทุน (`#investments`)

- นำเข้า Watchlist CSV โดยใช้หัว `Symbol,Side,Qty,Fill Price,Commission,Closing Time` ได้โดยตรง พร้อมตรวจแถวผิดและข้ามรายการซ้ำตามจำนวนครั้งที่เกิด
- รองรับ Buy/Sell เป็นหน่วยหุ้น ส่วน Dividend/Deposit/Withdrawal ใช้ Qty เป็นจำนวนเงิน ปันผลติดลบยังคงเป็นรายการปรับปันผล ไม่กระทบจำนวนหุ้น
- ถ้าไฟล์ไม่มี Currency ให้เลือกสกุลต้นฉบับก่อนนำเข้า ค่าเริ่มต้น USD เป็นสมมติฐานที่แสดงชัดเจน สมุดซื้อขายยังคำนวณแยกแต่ละสกุลเงิน หากเคยเลือกป้ายสกุลผิด แก้ทั้งสมุดได้โดยไม่เปลี่ยนจำนวนหุ้น ราคา ค่าธรรมเนียม วันที่ และ ID; ป้องกันการรวมกับสกุลปลายทางที่มีข้อมูลอยู่แล้ว
- ยอดหลักแสดง THB พร้อม USD ขนาดเล็ก ใช้เรตอ้างอิงรายวัน ECB ผ่าน Frankfurter (`/v2/providers/ecb/rate/usd/thb`) พร้อมวันที่และแหล่งที่มา ส่งเฉพาะคู่สกุลเงินสาธารณะ ไม่มีข้อมูลพอร์ตหรือธุรกรรมออกจากเครื่อง เรตบันทึกใน JSON สำรอง; ถ้าดึงเรตไม่ได้คงเรตเดิมและไม่สมมติราคาใหม่ การแปลงทั้งกราฟใช้เรตเดียวเพื่อแสดงผล ไม่ใช่กำไร FX ย้อนหลังหรือเรตซื้อขายจริงของ Dime
- รายชื่อหุ้นแยกตามตลาดและสกุลเงิน ค้นหา กรองสถานะ เปิดประวัติ แก้รายการ บันทึกซื้อขาย ฝากถอน ปันผล และลบพร้อมกู้คืนล่าสุดได้
- เลือกต้นทุน FIFO หรือเฉลี่ยถ่วงน้ำหนัก รวมค่าธรรมเนียม รองรับ Long/Short การขายข้ามศูนย์และซื้อคืน โดยใช้จำนวนหุ้นตาม CSV และไม่เติมรายการซื้อหรือ stock split ขึ้นเอง สมุดใหม่เริ่ม FIFO/long-only ส่วนสมุดเดิมคงวิธีเดิมเพื่อไม่เปลี่ยนประวัติโดยเงียบ มีโหมดถือหุ้นอย่างเดียวที่แยกรอบต้นทุนไม่ครบออกจากกำไรที่คำนวณได้
- แยกเงินสด มูลค่าหุ้น มูลค่าพอร์ต กำไรรับรู้ กำไรยังไม่ขาย ปันผล และกำไรรวม ตรวจกลับด้วยมูลค่าพอร์ตลบเงินทุนสุทธิ เงินฝาก/ถอนเป็นเงินทุน ไม่ใช่กำไร รองรับ Opening หุ้นยกมาก่อนรายการซื้อขายแรกและเงินสดเริ่มต้นแยกสกุลเงิน
- กำไรรับรู้สะสมเป็นยอดหลัก หุ้นที่ขายหมดแสดงกำไรที่ขายแล้วแทนมูลค่าหุ้นคงเหลือศูนย์ ตารางรายการปิดสถานะแยกเงินขายสุทธิ ต้นทุนเฉพาะหุ้นที่ขาย และกำไรตาม FIFO/ต้นทุนเฉลี่ยเดียวกับสมุดหลัก กรองปี/หุ้น ขยายทศนิยม USD และแก้รายการต้นทางได้ ไม่สร้างรายได้หรือเงินสดเพิ่มซ้ำจากการคำนวณกำไร รายการที่ต้นทุนไม่ครบยังคงรอตรวจ
- CSV ไม่มีเงินสดเริ่มต้น จึงใช้ 0 จนผู้ใช้กำหนดเอง กราฟพอร์ตใช้ราคา execution ที่ทราบ ณ วันนั้น และราคาที่ผู้ใช้ลงวันที่ไว้ ไม่ใช้ราคาล่าสุดย้อนใส่อดีต และไม่อ้างเป็น NAV ราคาตลาดรายวัน
- ราคาอ้างอิงใช้ราคาซื้อขายล่าสุดในไฟล์ หรือราคาที่กรอกเองพร้อมวันที่ ไม่ใช่ราคาตลาดสด เวลาใน CSV คงตามต้นฉบับโดยไม่สมมติเขตเวลา
- หน้าตรวจสอบแยกกำไรซื้อขาย ปันผล ค่าธรรมเนียมเงินสด ต้นทุนคงเหลือ และที่มาของราคา ระบุชัดเมื่อเป็นราคาซื้อขายล่าสุด มีช่วงหุ้นติดลบหรือเงินสดติดลบ ไม่อ้างว่ายอดจากไฟล์ที่ยังไม่ครบตรงกับ broker
- หุ้นที่สงสัยหน่วย/ทศนิยม/ค่าธรรมเนียมตั้งสถานะรอตรวจพร้อมเหตุผลได้ ยอดจะระบุว่าเป็นยอดจาก CSV ที่ยังรวมรายการรอตรวจ ไม่เปลี่ยนจำนวน ไม่เพิ่มรายการขาย และไม่ตัดสินทรัพย์ออกเองจนกว่าจะมีข้อมูลแก้ไขจริง
- ยืนยันชื่อผู้รับโอนจาก SCB ที่เป็น Dime ของตัวเองได้ จัดรายการเดิม/ครั้งถัดไปเป็นโอนภายในโดยไม่เปลี่ยนหลักฐานธนาคาร และเชื่อมกับ Deposit/Withdrawal ที่มีอยู่โดยไม่สร้างเงินฝากซ้ำ ไม่ใช้ชื่อบุคคลจริงหรือเลขบัญชีส่วนตัวเป็นกฎในซอร์สโค้ด
- รองรับแม่แบบเงินสด CSV เพิ่มเติม `Date,Type,Currency,Amount,Fee,Counter Currency,Counter Amount,Reference` (Deposit/Withdrawal/FX) พร้อมตรวจและเลือกก่อนเพิ่ม, occurrence deduplication และเตือนยอดเท่ากันภายใน 3 วัน FX เก็บสองขาสกุลเงินจริงและไม่จับคู่ขา FX เป็นเงินโอนจาก SCB หน้าบัญชีแสดงสมุด Dime และมูลค่าลงทุนแยกจาก snapshot เพื่อไม่บวกพอร์ตซ้ำ ยังไม่รองรับ Dime PDF จนกว่าจะมีไฟล์รูปแบบจริงสำหรับตรวจ parser
- บันทึกส่วนตัวและชื่อแสดงแยกรายหุ้น ส่งออก CSV ทั้งหมดหรือหุ้นเดียวได้ JSON สำรองรวมโน้ตหุ้นและราคาที่ตั้งเอง ส่วน CSV เก็บโน้ตระดับรายการ
- ข้อมูลจริงอยู่ใน localStorage และไฟล์สำรองส่วนตัวเท่านั้น ไม่ฝัง CSV ส่วนตัวในซอร์ส Git หรือแพ็กเกจเว็บ บัญชีเงินสด/สินทรัพย์แบบกรอกยอดรวม (บาท) ยังคงแยกจากสมุดลงทุน
- การนำเข้า SCB หรือ CSV เงินสดครั้งแรกจากโหมดตัวอย่างจะรักษาสมุดลงทุนส่วนตัวไว้ สำรองรุ่นเก่าที่ยังไม่มีสมุดลงทุนยังใช้ได้

### กราฟและการดูรายละเอียด

- ภาพรวมวางกราฟเต็มแถวใต้ยอดสรุป เลือกเงินสดคงเหลือ เงินเข้า/ออกแต่ละวัน หรือเงินเข้า/ออกสะสม การ์ด Statement อยู่ท้ายภาพรวม
- รายการแบบรายปี/ทั้งหมดแบ่งหัวตามเดือนและปี พร้อมยอดเข้า/ออกและจำนวนรายการของแต่ละกลุ่ม
- วิเคราะห์วางกราฟและหมวดรายการคนละแถว กดแท่งกราฟหรือปุ่มเดือนแล้วอัปเดต PeriodSelector และรายละเอียดในหน้าเดียวกัน เปิด/ปิดหมวดและแก้รายการจากหลักฐาน Statement ได้
- ธีมใช้ดำ/ส้มและข้อความสีขาวในโหมดมืด จุดเด่นเป็นส้มและ gradient animation ที่หยุดเมื่อ reduced-motion ปุ่มและกราฟมีสถานะเลือกชัดเจน

1. Bank and manual THB snapshot values are integer **satang**. Investment ledger quantities and amounts retain fractional precision in each record's explicit native currency and are never mixed into bank totals.
2. Consumption, investment contributions, and internal transfers have distinct meanings.
3. Legacy aggregate records exclude internal transfers. SCB records use actual in/out direction for the account cash balance, independently of income/expense classification; an unknown incoming transfer never becomes earned income implicitly.
4. The running balance adds opening cash and all prior-period net movements.
5. Largest-remainder allocation preserves every satang when percentages total 100.
6. Goal balances and investment valuations are manual snapshots. Editing them does not manufacture bank transactions.
7. The opening balance for SCB is the first imported statement opening balance. Per-file source balances and file/page/row provenance are retained. Statements from different account scopes must not be combined; the continuity gate rejects gaps, overlaps and balance mismatches.

## ขอบเขตของรุ่นนี้

- รองรับ SCB PDF แบบมีข้อความและเข้ารหัสผ่าน PDF.js Web Worker ในเครื่อง เลือกหลายไฟล์ ตรวจยอดแต่ละรายการ ยอดยกมาข้ามหน้า ยอดรวมและจำนวนรายการ พร้อมตรวจความต่อเนื่องข้ามเดือน ก่อนยืนยันนำเข้า ไม่รองรับไฟล์สแกน/OCR ในรุ่นนี้
- ยังไม่เชื่อมบัญชี SCB, broker, หรือราคาตลาด และไม่ซื้อขาย/โอนเงินจริง
- **ยังไม่ซิงก์ข้ามอุปกรณ์**: desktop และ iPhone ใช้ข้อมูลของเบราว์เซอร์แต่ละเครื่อง ต้องส่งออก/กู้คืนหากต้องการย้ายข้อมูล
- ข้อมูล browser-local ไม่ใช่ฐานข้อมูลบัญชีออนไลน์ที่มี encryption-at-rest หรือการสำรองฝั่งเซิร์ฟเวอร์ การล้างข้อมูลเว็บไซต์อาจลบข้อมูลในเครื่อง จึงมีการสำรอง JSON
- เปอร์เซ็นต์และพอร์ตตัวอย่างเป็น fixtures สำหรับทดลอง ไม่ใช่คำแนะนำลงทุน
- ทดสอบ responsive บน browser ได้ แต่ไม่ได้อ้างว่าผ่านการทดสอบบนอุปกรณ์ iPhone/Safari จริงหากไม่มีหลักฐาน

## ขั้นต่อไปสำหรับ production

เพิ่ม authenticated repository ฝั่งเซิร์ฟเวอร์, account-aware reconciliation, import batches และ rollback, PDF worker/OCR ที่ทดสอบกับไฟล์จริง, multi-device sync, และ automated browser integration tests โดยคง pure accounting services เดิมไว้

## Font license

Self-hosted Noto Sans Thai: SIL Open Font License in `public/fonts/OFL.txt`. `scripts/prepare-fonts.py` is an optional maintainer utility, not required to run the app.


## SCB verification and privacy

The SCB path was independently compared with pypdf on 12 user-selected monthly PDFs, 49 pages and 987 transactions. Every printed debit/credit total, item count, running balance, monthly opening and closing balance reconciled. Private fixtures, decrypted text, financial outputs, and PDF passwords are intentionally outside this repository and build. PDF passwords are held only in temporary input state and cleared after each read.

`npm run build` verifies that Next.js exports into the directory declared by `.openai/hosting.json`, that referenced entry bundles are current, and that the matching PDF worker exists. This prevents publishing a stale `out/` folder when export configuration changes.
